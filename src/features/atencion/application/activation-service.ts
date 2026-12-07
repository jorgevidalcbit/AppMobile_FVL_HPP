/**
 * Activation of the team (HU-11, E-07 for the leader): reads what P-07 shows (who leads, whether the
 * team is already standing in its positions and when «Hecho» was pressed) and saves it. A save is ONE
 * immutable `HPP_ACTIVACION` event that corrects the head of the chain, the audit entry of the leader
 * when it changed, the new revision of the attention and the pending operation with the whole body,
 * all in ONE transaction; the sync pass is asked only after the commit (BR-DB-01, CA-11.7). Saving
 * the same values again writes nothing (D11-04), the team is never un-defined (D11-05) and a closed
 * attention is read-only. It does not use the rules engine: nothing here is a clinical decision.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { Reader, UnitOfWork } from '../../../core/database/unit-of-work';
import { createAppError } from '../../../core/errors/app-error';
import type { Clock } from '../../../core/runtime/clock';
import type { IdGenerator } from '../../../core/runtime/id-generator';
import {
  activationOf,
  changeBetween,
  headOfActivationChain,
  headOfStartChain,
  isOpen,
  leaderChangeBetween,
  MAX_ACTIVATION_EVENTS,
  newActivationCorrection,
  newActivationEvent,
  readLeader,
  type Activation,
  type ActivationEvent,
  type Attention,
  type AuditEntry,
  type ComplexityLevel,
  type LeaderError,
} from '../domain';
import type { AttentionRepository, ChangeRecorder, UpdatePreparer } from './ports';

// Paso de la atención que queda al guardar: la pantalla del manejo (P-07).
const MANAGEMENT_STEP = 'P07';

export type ActivationView = {
  readonly activation: Activation;
  // Nivel de la atención: decide qué posiciones se muestran (CA-11.2).
  readonly level: ComplexityLevel;
  // Momento en que se presionó «Hecho» (hora del dispositivo y su desfase), nulo si aún no.
  readonly doneAt: { readonly occurredAt: number; readonly offsetMin: number } | null;
  // La atención admite cambios; una cerrada solo se consulta.
  readonly open: boolean;
};

export type LoadActivationResult =
  | { readonly ok: true; readonly view: ActivationView }
  | { readonly ok: false; readonly error: 'ATENCION_NO_ENCONTRADA' };

export type SaveActivationInput = {
  readonly attentionId: string;
  readonly userId: string;
  // Texto del líder tal como se digitó; vacío es «sin líder».
  readonly leader: string;
  // «Hecho»: el equipo queda definido en sus posiciones.
  readonly markDone: boolean;
};

export type SaveActivationResult =
  | {
      readonly ok: true;
      readonly changed: boolean;
      // Lo que queda vigente tras guardar y el momento de «Hecho»: la pantalla se actualiza con esto sin volver a leer.
      readonly activation: Activation;
      readonly doneAt: ActivationView['doneAt'];
    }
  | { readonly ok: false; readonly error: 'ATENCION_NO_ENCONTRADA' | 'ATENCION_CERRADA' }
  | { readonly ok: false; readonly error: 'LIDER_INVALIDO'; readonly reason: LeaderError }
  | { readonly ok: false; readonly error: 'LIMITE_DE_ACTIVACIONES' };

export type ActivationServiceDeps = {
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
    | 'appendActivation'
  >;
  readonly reader: () => Promise<Reader>;
  readonly prepareUpdate: UpdatePreparer;
  readonly recordChange: ChangeRecorder;
  readonly ids: IdGenerator;
  readonly clock: Clock;
};

export type ActivationService = {
  // Lo que P-07 muestra; se puede leer también en una atención cerrada y sin red.
  readonly load: (attentionId: string, userId: string) => Promise<LoadActivationResult>;
  // `afterSave` se llama una sola vez y solo si algo se guardó, después de confirmar la transacción.
  readonly save: (
    input: SaveActivationInput,
    afterSave?: () => void,
  ) => Promise<SaveActivationResult>;
};

// Cuando el equipo quedó definido: el primer evento de la cadena que lo dice.
const doneAtOf = (chain: readonly ActivationEvent[]): ActivationView['doneAt'] => {
  const done = chain.find((event) => event.teamDefined);
  return done === undefined ? null : { occurredAt: done.occurredAt, offsetMin: done.offsetMin };
};

export const createActivationService = ({
  unitOfWork,
  repository,
  reader,
  prepareUpdate,
  recordChange,
  ids,
  clock,
}: ActivationServiceDeps): ActivationService => {
  // La cadena guardada: vacía mientras no haya activación; si no es lineal, la base está dañada.
  const readChain = async (
    source: Reader,
    attentionId: string,
  ): Promise<{
    readonly chain: readonly ActivationEvent[];
    readonly head: ActivationEvent | null;
  }> => {
    const chain = await repository.activationChainOf(source, attentionId);
    const head = headOfActivationChain(chain);
    if (chain.length > 0 && head === null) {
      throw createAppError(
        'storage',
        'The activation events of the attention are not a valid chain',
      );
    }
    return { chain, head };
  };

  return {
    load: async (attentionId, userId) => {
      const source = await reader();
      const attention = await repository.find(source, attentionId);
      // Una atención de otro usuario del equipo se trata como inexistente: no se revela ni se toca.
      if (attention === null || attention.userId !== userId) {
        return { ok: false, error: 'ATENCION_NO_ENCONTRADA' };
      }
      const startHead = headOfStartChain(await repository.startChainOf(source, attentionId));
      if (startHead === null) {
        throw createAppError('storage', 'The start events of the attention are not a valid chain');
      }
      const { chain, head } = await readChain(source, attentionId);
      return {
        ok: true,
        view: {
          activation: activationOf(head),
          level: startHead.complexity,
          doneAt: doneAtOf(chain),
          open: isOpen(attention),
        },
      };
    },

    save: async ({ attentionId, userId, leader, markDone }, afterSave) => {
      const reading = readLeader(leader);
      if (!reading.ok) {
        return { ok: false, error: 'LIDER_INVALIDO', reason: reading.error };
      }
      const source = await reader();
      const attention = await repository.find(source, attentionId);
      if (attention === null || attention.userId !== userId) {
        return { ok: false, error: 'ATENCION_NO_ENCONTRADA' };
      }
      if (!isOpen(attention)) {
        return { ok: false, error: 'ATENCION_CERRADA' };
      }
      const { chain, head } = await readChain(source, attentionId);
      const current = activationOf(head);
      const change = changeBetween(current, { teamDefined: markDone, leader: reading.leader });
      if (change === null) {
        return { ok: true, changed: false, activation: current, doneAt: doneAtOf(chain) };
      }
      if (chain.length >= MAX_ACTIVATION_EVENTS) {
        return { ok: false, error: 'LIMITE_DE_ACTIVACIONES' };
      }
      const startChain = await repository.startChainOf(source, attentionId);
      const stateChanges = await repository.stateChangesOf(source, attentionId);
      const previousAudit = await repository.auditEntriesOf(source, attentionId);
      const measurementEvents = await repository.measurementsOf(source, attentionId);
      const contactEvents = await repository.contactsOf(source, attentionId);
      const treatmentEvents = await repository.treatmentsOf(source, attentionId);
      const now = clock.now();
      const offsetMin = clock.offsetMinutes();
      const eventId = ids.uuid();
      const event =
        head === null
          ? newActivationEvent({
              eventId,
              attentionId,
              userId,
              occurredAt: now,
              offsetMin,
              teamDefined: change.teamDefined,
              leader: change.leader,
            })
          : newActivationCorrection({
              eventId,
              head,
              userId,
              occurredAt: now,
              offsetMin,
              teamDefined: change.teamDefined,
              leader: change.leader,
            });
      // Cada cambio del líder se audita, también cuando se pone por primera vez (CA-11.6).
      const leaderChange = leaderChangeBetween(current.leader, change.leader);
      const newAudit: readonly AuditEntry[] =
        leaderChange === null
          ? []
          : [
              {
                auditId: ids.uuid(),
                attentionId,
                eventId,
                field: leaderChange.field,
                previousValue: leaderChange.previousValue,
                newValue: leaderChange.newValue,
                occurredAt: now,
                offsetMin,
                userId,
                recordedSeq: null,
              },
            ];
      const updated: Attention = {
        ...attention,
        localRevision: attention.localRevision + 1,
        currentStep: MANAGEMENT_STEP,
      };
      // La huella se calcula antes: la transacción dura solo lo que tardan las escrituras.
      const pending = await prepareUpdate({
        attention: updated,
        stateChanges,
        startEvents: startChain,
        auditEntries: [...previousAudit, ...newAudit],
        measurementEvents,
        activationEvents: [...chain, event],
        contactEvents,
        treatmentEvents,
      });
      await unitOfWork.run(async (tx) => {
        await repository.appendActivation(tx, {
          attentionId,
          expectedRevision: attention.localRevision,
          nextStep: updated.currentStep,
          event,
          audits: newAudit,
        });
        await recordChange(tx, pending);
      });
      try {
        afterSave?.();
      } catch {
        // Pedir el envío es un favor: lo guardado ya está y el motor reintenta solo.
      }
      return {
        ok: true,
        changed: true,
        activation: { teamDefined: change.teamDefined, leader: change.leader },
        doneAt: doneAtOf([...chain, event]),
      };
    },
  };
};
