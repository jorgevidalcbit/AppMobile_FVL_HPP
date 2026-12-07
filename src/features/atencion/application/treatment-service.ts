/**
 * Steps A, B and C of the stage protocol (HU-14, P-08): reads what the screen shows (what is done and
 * when, the notices of the rules MSG-18 and MSG-17, whether the uterine massage is offered) and
 * registers each «Hecho» and each correction. The hour is the one the device reads (CA-14.2). Nothing
 * here is a clinical decision: the engine only gives the notices and which elements are offered. A
 * registration is ONE immutable event plus the new revision of the attention and the pending operation
 * with the whole body, all in ONE transaction; the sync pass is asked only after the commit (CA-14.15,
 * BR-DB-01). It works with no network. A second press on the same item within a few seconds is taken as
 * an accidental double tap and not saved again (CA-14.14). A mistake is never erased: a correction is a
 * new event that voids the wrong one (CA-14.13). A closed attention is read-only.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import type { Reader, UnitOfWork } from '../../../core/database/unit-of-work';
import { createAppError } from '../../../core/errors/app-error';
import type { MotorState } from '../../../core/motor';
import type { Clock } from '../../../core/runtime/clock';
import type { IdGenerator } from '../../../core/runtime/id-generator';
import {
  activeCountOf,
  activeMarksOf,
  engineMarkingsOf,
  findVoidable,
  headOfStartChain,
  isMedicine,
  isOpen,
  LETTER_OF_ITEM,
  MAX_TREATMENT_EVENTS,
  newTreatmentMark,
  newTreatmentVoid,
  nextOrdinalOf,
  patientDataOf,
  TREATMENT_ITEMS,
  type Attention,
  type ComplexityLevel,
  type MisoprostolRoute,
  type StepLetter,
  type TreatmentEvent,
  type TreatmentItem,
} from '../domain';
import type { AttentionRepository, ChangeRecorder, UpdatePreparer } from './ports';
import { reconstructState } from './reconstruct-state';

// Dos «Hecho» del mismo elemento con menos de este tiempo entre sí son un toque doble, no dos dosis (D14-09).
export const DOUBLE_TAP_WINDOW_MS = 10_000;

// El paso de la atención cuando se está en P-08.
const ABCDE_STEP = 'P08';

// El mensaje del recordatorio de ácido tranexámico y el del esquema de metilergonovina (los textos son del motor).
const NOTICE_IDS = ['MSG-18', 'MSG-17'] as const;
export type AbcdeNoticeId = (typeof NOTICE_IDS)[number];

const MASSAGE_VISIBILITY_KEY = 'masaje_uterino';

export type AbcdeMarkView = {
  readonly eventId: string;
  readonly occurredAt: number;
  readonly offsetMin: number;
  readonly route: MisoprostolRoute | null;
  readonly ordinal: number | null;
};

export type AbcdeItemView = {
  readonly item: TreatmentItem;
  readonly letter: StepLetter;
  // Las reglas ofrecen el elemento (solo el masaje uterino puede no ofrecerse, R-VI-02).
  readonly visible: boolean;
  // Lo registrado y no anulado, de la hora más antigua a la más reciente.
  readonly marks: readonly AbcdeMarkView[];
};

export type AbcdeNotice = {
  readonly id: AbcdeNoticeId;
  readonly text: string;
};

export type AbcdeView = {
  // La atención admite cambios; una cerrada solo se consulta.
  readonly open: boolean;
  // Estadio vigente según las reglas (1, 2 o 3); nulo si todavía no hay.
  readonly stage: 1 | 2 | 3 | null;
  // Nivel de complejidad del hospital: cambia el texto de la solicitud de paraclínicos (V-39).
  readonly level: ComplexityLevel;
  readonly items: readonly AbcdeItemView[];
  // Avisos del motor, vacíos si no hay ninguno.
  readonly notices: readonly AbcdeNotice[];
  // Falta el recordatorio de ácido tranexámico (hay una dosis y aún no se cumple el tiempo): la pantalla
  // vuelve a leer cada pocos segundos hasta que el motor lo muestre.
  readonly watchReminder: boolean;
};

export type LoadAbcdeResult =
  | { readonly ok: true; readonly view: AbcdeView }
  | { readonly ok: false; readonly error: 'ATENCION_NO_ENCONTRADA' | 'REGLAS_NO_DISPONIBLES' };

export type MarkTreatmentInput = {
  readonly attentionId: string;
  readonly userId: string;
  readonly item: TreatmentItem;
  // Solo el misoprostol lleva vía.
  readonly route?: MisoprostolRoute;
};

export type VoidTreatmentInput = {
  readonly attentionId: string;
  readonly userId: string;
  // El registro equivocado que se anula.
  readonly eventId: string;
};

export type TreatmentWriteError =
  | 'ATENCION_NO_ENCONTRADA'
  | 'ATENCION_CERRADA'
  | 'LIMITE_DE_REGISTROS'
  | 'VIA_REQUERIDA'
  | 'VIA_NO_APLICA'
  | 'ELEMENTO_NO_DISPONIBLE'
  | 'REGISTRO_NO_ENCONTRADO'
  | 'REGLAS_NO_DISPONIBLES';

export type TreatmentWriteResult =
  | {
      readonly ok: true;
      // Falso si no se guardó nada porque ya estaba hecho o el toque se tomó como doble.
      readonly saved: boolean;
    }
  | { readonly ok: false; readonly error: TreatmentWriteError };

export type TreatmentServiceDeps = {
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
    | 'appendTreatment'
  >;
  readonly reader: () => Promise<Reader>;
  readonly prepareUpdate: UpdatePreparer;
  readonly recordChange: ChangeRecorder;
  readonly ids: IdGenerator;
  readonly clock: Clock;
  // El motor se pide en cada llamada: carga y valida las reglas la primera vez y no al abrir la app.
  readonly motor: () => MotorState;
};

export type TreatmentService = {
  // Lo que P-08 muestra; se puede leer también en una atención cerrada y sin red.
  readonly load: (attentionId: string, userId: string) => Promise<LoadAbcdeResult>;
  // `afterSave` se llama una sola vez y solo si algo se guardó, después de confirmar la transacción.
  readonly mark: (
    input: MarkTreatmentInput,
    afterSave?: () => void,
  ) => Promise<TreatmentWriteResult>;
  readonly voidMark: (
    input: VoidTreatmentInput,
    afterSave?: () => void,
  ) => Promise<TreatmentWriteResult>;
};

const markViewOf = (event: TreatmentEvent): AbcdeMarkView => ({
  eventId: event.eventId,
  occurredAt: event.occurredAt,
  offsetMin: event.offsetMin,
  route: event.route,
  ordinal: event.ordinal,
});

const stageOf = (value: unknown): 1 | 2 | 3 | null =>
  value === 1 || value === 2 || value === 3 ? value : null;

// Una atención de otro usuario del equipo se trata como inexistente: no se revela ni se toca.
const ownOf = (attention: Attention | null, userId: string): attention is Attention =>
  attention !== null && attention.userId === userId;

export const createTreatmentService = ({
  unitOfWork,
  repository,
  reader,
  prepareUpdate,
  recordChange,
  ids,
  clock,
  motor: motorOf,
}: TreatmentServiceDeps): TreatmentService => {
  type Engine = { readonly massageOffered: boolean; readonly stage: 1 | 2 | 3 | null } & {
    readonly notices: readonly AbcdeNotice[];
    readonly reminderPending: boolean;
  };

  // Lo que dicen las reglas en P-08 sobre lo ya registrado; nulo si no hay reglas disponibles.
  const askEngine = async (
    source: Reader,
    attentionId: string,
    events: readonly TreatmentEvent[],
    now: number,
  ): Promise<Engine | null | 'UNAVAILABLE'> => {
    const measurements = await repository.measurementsOf(source, attentionId);
    // Sin mediciones no hay HPP confirmada ni estadio: no hay avisos ni masaje, ni hacen falta las reglas.
    if (measurements.length === 0) {
      return null;
    }
    const head = headOfStartChain(await repository.startChainOf(source, attentionId));
    if (head === null) {
      throw createAppError('storage', 'The start events of the attention are not a valid chain');
    }
    const state = motorOf();
    if (state.status !== 'ready') {
      return 'UNAVAILABLE';
    }
    const rebuilt = reconstructState({
      motor: state.motor,
      level: head.complexity,
      patient: patientDataOf(head),
      measurements,
    });
    const marked = engineMarkingsOf(events);
    const shown = state.motor.evaluate(
      {
        ...rebuilt,
        pantalla: 'P-08',
        ahora: now,
        datos: { ...rebuilt.datos, ...marked.datos },
        marcas: { ...rebuilt.marcas, ...marked.marcas },
      },
      'P-08',
      'mostrar',
      { registrarHistorial: false },
    );
    // El recordatorio de ácido tranexámico pide repetir la dosis: con la segunda dosis ya dada deja de aplicar.
    const repeated = activeCountOf(events, 'TRANEXAMIC_ACID') >= 2;
    const notices = NOTICE_IDS.flatMap((id) => {
      const item = shown.alertas.find((candidate) => candidate.msg === id);
      return item === undefined || (id === 'MSG-17' && repeated) ? [] : [{ id, text: item.texto }];
    });
    const single = activeCountOf(events, 'TRANEXAMIC_ACID') === 1;
    return {
      massageOffered: shown.visibilidad[MASSAGE_VISIBILITY_KEY]?.visible === true,
      stage: stageOf(rebuilt.sesion.estadio_actual),
      notices,
      reminderPending: single && !notices.some((notice) => notice.id === 'MSG-17'),
    };
  };

  const loadEvents = async (
    source: Reader,
    attentionId: string,
  ): Promise<readonly TreatmentEvent[]> => repository.treatmentsOf(source, attentionId);

  // Guarda un evento nuevo con todo lo demás de la atención en una sola transacción.
  const append = async (
    source: Reader,
    attention: Attention,
    events: readonly TreatmentEvent[],
    event: TreatmentEvent,
    afterSave?: () => void,
  ): Promise<void> => {
    const startChain = await repository.startChainOf(source, attention.attentionId);
    if (headOfStartChain(startChain) === null) {
      throw createAppError('storage', 'The start events of the attention are not a valid chain');
    }
    // La atención sigue en P-08 mientras se registra.
    const updated: Attention = {
      ...attention,
      localRevision: attention.localRevision + 1,
      currentStep: ABCDE_STEP,
    };
    // La huella se calcula antes: la transacción dura solo lo que tardan las escrituras.
    const pending = await prepareUpdate({
      attention: updated,
      stateChanges: await repository.stateChangesOf(source, attention.attentionId),
      startEvents: startChain,
      auditEntries: await repository.auditEntriesOf(source, attention.attentionId),
      measurementEvents: await repository.measurementsOf(source, attention.attentionId),
      activationEvents: await repository.activationChainOf(source, attention.attentionId),
      contactEvents: await repository.contactsOf(source, attention.attentionId),
      treatmentEvents: [...events, event],
    });
    await unitOfWork.run(async (tx) => {
      await repository.appendTreatment(tx, {
        attentionId: attention.attentionId,
        expectedRevision: attention.localRevision,
        nextStep: updated.currentStep,
        events: [event],
      });
      await recordChange(tx, pending);
    });
    try {
      afterSave?.();
    } catch {
      // Pedir el envío es un favor: lo guardado ya está y el motor reintenta solo.
    }
  };

  return {
    load: async (attentionId, userId) => {
      const source = await reader();
      const attention = await repository.find(source, attentionId);
      if (!ownOf(attention, userId)) {
        return { ok: false, error: 'ATENCION_NO_ENCONTRADA' };
      }
      const events = await loadEvents(source, attentionId);
      const head = headOfStartChain(await repository.startChainOf(source, attentionId));
      if (head === null) {
        throw createAppError('storage', 'The start events of the attention are not a valid chain');
      }
      const engine = await askEngine(source, attentionId, events, clock.now());
      if (engine === 'UNAVAILABLE') {
        return { ok: false, error: 'REGLAS_NO_DISPONIBLES' };
      }
      const active = activeMarksOf(events);
      return {
        ok: true,
        view: {
          open: isOpen(attention),
          stage: engine?.stage ?? null,
          level: head.complexity,
          items: TREATMENT_ITEMS.map((item) => ({
            item,
            letter: LETTER_OF_ITEM[item],
            visible: item === 'UTERINE_MASSAGE' ? engine?.massageOffered === true : true,
            marks: active.filter((event) => event.item === item).map(markViewOf),
          })),
          notices: engine?.notices ?? [],
          watchReminder: engine?.reminderPending === true,
        },
      };
    },

    mark: async ({ attentionId, userId, item, route }, afterSave) => {
      if (item === 'MISOPROSTOL' && route === undefined) {
        return { ok: false, error: 'VIA_REQUERIDA' };
      }
      if (item !== 'MISOPROSTOL' && route !== undefined) {
        return { ok: false, error: 'VIA_NO_APLICA' };
      }
      const source = await reader();
      const attention = await repository.find(source, attentionId);
      if (!ownOf(attention, userId)) {
        return { ok: false, error: 'ATENCION_NO_ENCONTRADA' };
      }
      if (!isOpen(attention)) {
        return { ok: false, error: 'ATENCION_CERRADA' };
      }
      const events = await loadEvents(source, attentionId);
      const now = clock.now();
      const same = activeMarksOf(events, item).filter(
        (event) => item !== 'MISOPROSTOL' || event.route === route,
      );
      // Un paso se hace una vez: tocarlo de nuevo no cambia nada.
      if (!isMedicine(item) && same.length > 0) {
        return { ok: true, saved: false };
      }
      // Dos toques seguidos sobre el mismo medicamento son un toque doble.
      const last = same.at(-1);
      if (last !== undefined && Math.abs(now - last.occurredAt) < DOUBLE_TAP_WINDOW_MS) {
        return { ok: true, saved: false };
      }
      if (events.length >= MAX_TREATMENT_EVENTS) {
        return { ok: false, error: 'LIMITE_DE_REGISTROS' };
      }
      // El masaje uterino solo se ofrece según el estadio y el nivel (R-VI-02): las reglas lo dicen.
      if (item === 'UTERINE_MASSAGE') {
        const engine = await askEngine(source, attentionId, events, now);
        if (engine === 'UNAVAILABLE') {
          return { ok: false, error: 'REGLAS_NO_DISPONIBLES' };
        }
        if (engine?.massageOffered !== true) {
          return { ok: false, error: 'ELEMENTO_NO_DISPONIBLE' };
        }
      }
      const event = newTreatmentMark({
        eventId: ids.uuid(),
        attentionId,
        userId,
        occurredAt: now,
        offsetMin: clock.offsetMinutes(),
        item,
        route: route ?? null,
        ordinal: nextOrdinalOf(events, item),
      });
      await append(source, attention, events, event, afterSave);
      return { ok: true, saved: true };
    },

    voidMark: async ({ attentionId, userId, eventId }, afterSave) => {
      const source = await reader();
      const attention = await repository.find(source, attentionId);
      if (!ownOf(attention, userId)) {
        return { ok: false, error: 'ATENCION_NO_ENCONTRADA' };
      }
      if (!isOpen(attention)) {
        return { ok: false, error: 'ATENCION_CERRADA' };
      }
      const events = await loadEvents(source, attentionId);
      const target = findVoidable(events, eventId);
      if (target === null) {
        // Ya anulado (un toque doble): nada que hacer. Si nunca existió, no se inventa.
        const known = events.some(
          (event) => event.eventId === eventId && event.correctsEventId === null,
        );
        return known ? { ok: true, saved: false } : { ok: false, error: 'REGISTRO_NO_ENCONTRADO' };
      }
      if (events.length >= MAX_TREATMENT_EVENTS) {
        return { ok: false, error: 'LIMITE_DE_REGISTROS' };
      }
      const event = newTreatmentVoid({
        eventId: ids.uuid(),
        target,
        userId,
        occurredAt: clock.now(),
        offsetMin: clock.offsetMinutes(),
      });
      await append(source, attention, events, event, afterSave);
      return { ok: true, saved: true };
    },
  };
};
