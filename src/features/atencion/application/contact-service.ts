/**
 * Contact with the Hospital Padrino (HU-13): reads what the contact notice of P-05 or P-07 shows (the
 * notices of the rules and the contacts already registered) and registers a new contact when the user
 * presses «Hecho». Nothing here is a clinical decision: the engine only gives the notices. A registration
 * is ONE immutable `CONTACTO` event plus the new revision of the attention and the pending operation
 * with the whole body, all in ONE transaction; the sync pass is asked only after the commit (CA-13.9,
 * BR-DB-01). It works with no network: dialing is done by the phone, never by the app (CA-13.9). More
 * than one contact can be registered (CA-13.5); only a second press within a few seconds of the last
 * one is taken as an accidental double tap and not saved again (D13-06). A closed attention is
 * read-only. It does not use the rules engine and it sends nothing to the hospital (CA-13.10).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { Reader, UnitOfWork } from '../../../core/database/unit-of-work';
import type { MotorState } from '../../../core/motor';
import type { Clock } from '../../../core/runtime/clock';
import type { IdGenerator } from '../../../core/runtime/id-generator';
import {
  CONTACT_REASON_OF_SCREEN,
  contactSettles,
  contactsFor,
  headOfStartChain,
  isOpen,
  lastContactOf,
  MAX_CONTACT_EVENTS,
  newContactEvent,
  patientDataOf,
  type Attention,
  type ContactReason,
  type ContactScreen,
} from '../domain';
import { createAppError } from '../../../core/errors/app-error';
import { readContactNotices, type ContactNotice } from './contact-prompt';
import type { AttentionRepository, ChangeRecorder, UpdatePreparer } from './ports';
import { reconstructState } from './reconstruct-state';

// Dos «Hecho» con menos de este tiempo entre sí son un toque doble, no dos llamadas (D13-06).
export const DOUBLE_TAP_WINDOW_MS = 10_000;

export type RegisteredContact = {
  readonly eventId: string;
  readonly occurredAt: number;
  readonly offsetMin: number;
  readonly reason: ContactReason;
};

export type ContactPrompt = {
  // Por qué se pide el contacto en esta pantalla; es el motivo con que se registra «Hecho».
  readonly reason: ContactReason;
  // Los avisos del motor; vacíos si en esta pantalla no hay nada que pedir (no se muestra el panel).
  readonly notices: readonly ContactNotice[];
  // Contactos de este motivo ya registrados, del primero al último.
  readonly contacts: readonly RegisteredContact[];
  // Un contacto ya atendió el aviso: deja de ser prominente (CA-13.5).
  readonly settled: boolean;
  // La atención admite cambios; una cerrada solo se consulta.
  readonly open: boolean;
};

export type LoadContactPromptResult =
  | { readonly ok: true; readonly prompt: ContactPrompt }
  | { readonly ok: false; readonly error: 'ATENCION_NO_ENCONTRADA' | 'REGLAS_NO_DISPONIBLES' };

export type RegisterContactInput = {
  readonly attentionId: string;
  readonly userId: string;
  // La pantalla del aviso: de ella sale el motivo del contacto.
  readonly screen: ContactScreen;
};

export type RegisterContactResult =
  | {
      readonly ok: true;
      // Falso si el toque se tomó como doble y no se guardó nada.
      readonly saved: boolean;
      // Los contactos de este motivo tras registrar; el aviso queda atendido en los dos casos.
      readonly contacts: readonly RegisteredContact[];
    }
  | { readonly ok: false; readonly error: 'ATENCION_NO_ENCONTRADA' | 'ATENCION_CERRADA' }
  | { readonly ok: false; readonly error: 'LIMITE_DE_CONTACTOS' };

export type ContactServiceDeps = {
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
    | 'appendContact'
  >;
  readonly reader: () => Promise<Reader>;
  readonly prepareUpdate: UpdatePreparer;
  readonly recordChange: ChangeRecorder;
  readonly ids: IdGenerator;
  readonly clock: Clock;
  // El motor se pide en cada llamada: carga y valida las reglas la primera vez y no al abrir la app.
  readonly motor: () => MotorState;
};

export type ContactService = {
  // Lo que el aviso de P-05 o P-07 muestra; se puede leer también en una atención cerrada y sin red.
  readonly loadPrompt: (
    attentionId: string,
    userId: string,
    screen: ContactScreen,
  ) => Promise<LoadContactPromptResult>;
  // `afterSave` se llama una sola vez y solo si algo se guardó, después de confirmar la transacción.
  readonly register: (
    input: RegisterContactInput,
    afterSave?: () => void,
  ) => Promise<RegisterContactResult>;
};

const viewOf = (
  events: readonly {
    readonly eventId: string;
    readonly occurredAt: number;
    readonly offsetMin: number;
    readonly reason: ContactReason;
  }[],
): readonly RegisteredContact[] =>
  events.map(({ eventId, occurredAt, offsetMin, reason }) => ({
    eventId,
    occurredAt,
    offsetMin,
    reason,
  }));

// Una atención de otro usuario del equipo se trata como inexistente: no se revela ni se toca.
const ownOf = (attention: Attention | null, userId: string): attention is Attention =>
  attention !== null && attention.userId === userId;

export const createContactService = ({
  unitOfWork,
  repository,
  reader,
  prepareUpdate,
  recordChange,
  ids,
  clock,
  motor: motorOf,
}: ContactServiceDeps): ContactService => ({
  loadPrompt: async (attentionId, userId, screen) => {
    const source = await reader();
    const attention = await repository.find(source, attentionId);
    if (!ownOf(attention, userId)) {
      return { ok: false, error: 'ATENCION_NO_ENCONTRADA' };
    }
    const reason = CONTACT_REASON_OF_SCREEN[screen];
    const open = isOpen(attention);
    const events = await repository.contactsOf(source, attentionId);
    const contacts = viewOf(contactsFor(events, reason));
    const measurements = await repository.measurementsOf(source, attentionId);
    // Sin mediciones no hay HPP confirmada ni estadio: no hay nada que pedir, ni hacen falta las reglas.
    if (measurements.length === 0) {
      return { ok: true, prompt: { reason, notices: [], contacts, settled: false, open } };
    }
    const head = headOfStartChain(await repository.startChainOf(source, attentionId));
    if (head === null) {
      throw createAppError('storage', 'The start events of the attention are not a valid chain');
    }
    const state = motorOf();
    if (state.status !== 'ready') {
      return { ok: false, error: 'REGLAS_NO_DISPONIBLES' };
    }
    const rebuilt = reconstructState({
      motor: state.motor,
      level: head.complexity,
      patient: patientDataOf(head),
      measurements,
    });
    const notices = readContactNotices({ motor: state.motor, state: rebuilt, screen });
    const lastMeasurementAt = Math.max(...measurements.map((event) => event.occurredAt));
    return {
      ok: true,
      prompt: {
        reason,
        notices,
        contacts,
        settled: contactSettles(events, reason, lastMeasurementAt),
        open,
      },
    };
  },

  register: async ({ attentionId, userId, screen }, afterSave) => {
    const reason = CONTACT_REASON_OF_SCREEN[screen];
    const source = await reader();
    const attention = await repository.find(source, attentionId);
    if (!ownOf(attention, userId)) {
      return { ok: false, error: 'ATENCION_NO_ENCONTRADA' };
    }
    if (!isOpen(attention)) {
      return { ok: false, error: 'ATENCION_CERRADA' };
    }
    const contactEvents = await repository.contactsOf(source, attentionId);
    const now = clock.now();
    const last = lastContactOf(contactsFor(contactEvents, reason));
    if (last !== null && Math.abs(now - last.occurredAt) < DOUBLE_TAP_WINDOW_MS) {
      return { ok: true, saved: false, contacts: viewOf(contactsFor(contactEvents, reason)) };
    }
    if (contactEvents.length >= MAX_CONTACT_EVENTS) {
      return { ok: false, error: 'LIMITE_DE_CONTACTOS' };
    }
    const startChain = await repository.startChainOf(source, attentionId);
    if (headOfStartChain(startChain) === null) {
      throw createAppError('storage', 'The start events of the attention are not a valid chain');
    }
    const event = newContactEvent({
      eventId: ids.uuid(),
      attentionId,
      userId,
      occurredAt: now,
      offsetMin: clock.offsetMinutes(),
      reason,
    });
    // El contacto no mueve la atención de paso: se queda en la pantalla en que estaba.
    const updated: Attention = { ...attention, localRevision: attention.localRevision + 1 };
    // La huella se calcula antes: la transacción dura solo lo que tardan las escrituras.
    const pending = await prepareUpdate({
      attention: updated,
      stateChanges: await repository.stateChangesOf(source, attentionId),
      startEvents: startChain,
      auditEntries: await repository.auditEntriesOf(source, attentionId),
      measurementEvents: await repository.measurementsOf(source, attentionId),
      activationEvents: await repository.activationChainOf(source, attentionId),
      contactEvents: [...contactEvents, event],
      treatmentEvents: await repository.treatmentsOf(source, attentionId),
    });
    await unitOfWork.run(async (tx) => {
      await repository.appendContact(tx, {
        attentionId,
        expectedRevision: attention.localRevision,
        nextStep: updated.currentStep,
        event,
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
      saved: true,
      contacts: viewOf(contactsFor([...contactEvents, event], reason)),
    };
  },
});
