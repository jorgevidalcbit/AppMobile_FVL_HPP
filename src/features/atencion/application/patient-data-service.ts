/**
 * Saves and reads the basic data of the patient (F2 and F3 of HU-02, E-07). Saving writes, in ONE
 * transaction, a correction of the start event with the new data, one audit entry per changed
 * field, the new revision of the attention and the pending operation with the whole body; if any of
 * them fails nothing is kept (CA-E07.4, CA-E07.5, CA-02.8). A save that changes nothing writes
 * nothing and does not raise the revision (D2-04). The sync pass is asked only after the commit, and
 * a failure of that request never undoes the save.
 *
 * Every operation carries the whole body (BR-SYNC-03): the saved measurements (HU-03) travel with it,
 * so changing the data of the patient after measuring does not send a body without them (D3-22).
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import type { Reader, UnitOfWork } from '../../../core/database/unit-of-work';
import { createAppError } from '../../../core/errors/app-error';
import type { Clock } from '../../../core/runtime/clock';
import type { IdGenerator } from '../../../core/runtime/id-generator';
import {
  ageInYears,
  changesBetween,
  compareDates,
  headOfStartChain,
  isOpen,
  localDateOf,
  MAX_START_EVENTS,
  newStartCorrection,
  parseIsoDate,
  patientDataOf,
  stepAfterPatientData,
  WEIGHT_HARD_MAX_TENTHS,
  type Attention,
  type AuditEntry,
  type LocalDate,
  type PatientData,
} from '../domain';
import type { AttentionRepository, ChangeRecorder, UpdatePreparer } from './ports';

export type SavePatientDataInput = {
  readonly attentionId: string;
  // Ya validados (y confirmados por el usuario si estaban fuera de rango): fecha `YYYY-MM-DD` y décimas de kg.
  readonly data: { readonly birthDate: string; readonly weightTenthsKg: number | null };
  readonly userId: string;
};

export type SavePatientDataResult =
  | { readonly ok: true; readonly changed: boolean }
  | { readonly ok: false; readonly error: 'ATENCION_NO_ENCONTRADA' | 'ATENCION_CERRADA' };

export type PatientDataView = {
  readonly data: PatientData;
  // Fecha local de la visita: la edad se calcula a esa fecha y no cambia con el paso de los días.
  readonly visitDate: LocalDate;
  readonly ageYears: number | null;
  // Una atención cerrada es de solo lectura.
  readonly editable: boolean;
};

export type PatientDataServiceDeps = {
  readonly unitOfWork: UnitOfWork;
  readonly repository: Pick<
    AttentionRepository,
    | 'find'
    | 'stateChangesOf'
    | 'startChainOf'
    | 'auditEntriesOf'
    | 'measurementsOf'
    | 'activationChainOf'
    | 'contactsOf'
    | 'treatmentsOf'
    | 'appendPatientData'
  >;
  readonly reader: () => Promise<Reader>;
  readonly prepareUpdate: UpdatePreparer;
  readonly recordChange: ChangeRecorder;
  readonly ids: IdGenerator;
  readonly clock: Clock;
};

export type PatientDataService = {
  // `afterSave` se llama una sola vez y solo si algo se guardó, después de confirmar la transacción.
  readonly save: (
    input: SavePatientDataInput,
    afterSave?: () => void,
  ) => Promise<SavePatientDataResult>;
  // Null si la atención no existe en este dispositivo.
  readonly load: (attentionId: string) => Promise<PatientDataView | null>;
};

const visitDateOf = (attention: Attention): LocalDate =>
  localDateOf(attention.openedAt, attention.openedOffsetMin);

// Última defensa: la pantalla ya validó, pero el servicio no guarda lo que el servidor rechazaría.
const isSavable = (data: SavePatientDataInput['data'], today: LocalDate): boolean => {
  const birth = parseIsoDate(data.birthDate);
  const weight = data.weightTenthsKg;
  return (
    birth !== null &&
    compareDates(birth, today) <= 0 &&
    (weight === null ||
      (Number.isInteger(weight) && weight >= 1 && weight <= WEIGHT_HARD_MAX_TENTHS))
  );
};

export const createPatientDataService = ({
  unitOfWork,
  repository,
  reader,
  prepareUpdate,
  recordChange,
  ids,
  clock,
}: PatientDataServiceDeps): PatientDataService => ({
  save: async ({ attentionId, data, userId }, afterSave) => {
    if (userId.trim() === '') {
      throw createAppError('invalid-input', 'There is no user to attribute the change to');
    }
    const now = clock.now();
    const offsetMin = clock.offsetMinutes();
    if (!isSavable(data, localDateOf(now, offsetMin))) {
      throw createAppError('invalid-input', 'The patient data is not valid');
    }
    const source = await reader();
    const attention = await repository.find(source, attentionId);
    // Una atención de otro usuario del equipo se trata como inexistente: no se revela ni se toca.
    if (attention === null || attention.userId !== userId) {
      return { ok: false, error: 'ATENCION_NO_ENCONTRADA' };
    }
    if (!isOpen(attention)) {
      return { ok: false, error: 'ATENCION_CERRADA' };
    }
    const chain = await repository.startChainOf(source, attentionId);
    const head = headOfStartChain(chain);
    if (head === null) {
      throw createAppError('storage', 'The start events of the attention are not a valid chain');
    }
    if (chain.length >= MAX_START_EVENTS) {
      throw createAppError('invalid-input', 'The patient data was changed too many times');
    }
    const changes = changesBetween(patientDataOf(head), data);
    if (changes.length === 0) {
      return { ok: true, changed: false };
    }
    const stateChanges = await repository.stateChangesOf(source, attentionId);
    const previousAudit = await repository.auditEntriesOf(source, attentionId);
    const measurementEvents = await repository.measurementsOf(source, attentionId);
    const activationEvents = await repository.activationChainOf(source, attentionId);
    const contactEvents = await repository.contactsOf(source, attentionId);
    const treatmentEvents = await repository.treatmentsOf(source, attentionId);
    const correction = newStartCorrection({
      eventId: ids.uuid(),
      head,
      userId,
      occurredAt: now,
      offsetMin,
      birthDate: data.birthDate,
      weightTenthsKg: data.weightTenthsKg,
    });
    const newAudit: readonly AuditEntry[] = changes.map((change) => ({
      auditId: ids.uuid(),
      attentionId,
      eventId: correction.eventId,
      field: change.field,
      previousValue: change.previousValue,
      newValue: change.newValue,
      occurredAt: now,
      offsetMin,
      userId,
      recordedSeq: null,
    }));
    const updated: Attention = {
      ...attention,
      localRevision: attention.localRevision + 1,
      currentStep: stepAfterPatientData(attention.currentStep),
    };
    // La huella se calcula antes: la transacción dura solo lo que tardan las escrituras.
    const change = await prepareUpdate({
      attention: updated,
      stateChanges,
      startEvents: [...chain, correction],
      auditEntries: [...previousAudit, ...newAudit],
      measurementEvents,
      activationEvents,
      contactEvents,
      treatmentEvents,
    });
    await unitOfWork.run(async (tx) => {
      await repository.appendPatientData(tx, {
        attentionId,
        expectedRevision: attention.localRevision,
        nextStep: updated.currentStep,
        correction,
        audits: newAudit,
      });
      await recordChange(tx, change);
    });
    try {
      afterSave?.();
    } catch {
      // Pedir el envío es un favor: lo guardado ya está y el motor reintenta solo.
    }
    return { ok: true, changed: true };
  },
  load: async (attentionId) => {
    const source = await reader();
    const attention = await repository.find(source, attentionId);
    if (attention === null) {
      return null;
    }
    const head = headOfStartChain(await repository.startChainOf(source, attentionId));
    if (head === null) {
      throw createAppError('storage', 'The start events of the attention are not a valid chain');
    }
    const data = patientDataOf(head);
    const visitDate = visitDateOf(attention);
    const birth = data.birthDate === null ? null : parseIsoDate(data.birthDate);
    return {
      data,
      visitDate,
      ageYears: birth === null ? null : ageInYears(birth, visitDate),
      editable: isOpen(attention),
    };
  },
});
