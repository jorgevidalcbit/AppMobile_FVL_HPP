/**
 * Clinical flow of the evaluation (HU-03, E-08): review what was typed in P-03, confirm it in P-04
 * and show the live shock index. It is the only place of the app that talks to the rules engine
 * (APP-02): the screens ask this service and decide nothing clinical themselves.
 *
 * Every call rebuilds the engine state from the saved events (`reconstructState`). Confirming runs
 * the rules, saves ONE immutable measurement (what was typed and the rules version, never the IC or
 * the result) and the pending operation with the whole body in ONE transaction; the sync pass is
 * asked only after the commit, and a failure of that request never undoes the save (CA-03.12,
 * CA-E08.5). Without a valid set of rules nothing is decided or saved (CA-E08.7).
 *
 * HU-04 adds the diagnosis result of P-05 (`loadDiagnosis`, calculated, never stored) and the closing
 * of an attention whose result is «No cumple» (`closeAttention`): the engine decides whether it may
 * close and the closing is saved with its pending operation in ONE transaction.
 *
 * HU-07 adds the stage of the hemorrhage of P-06 (`loadSeverity`, calculated, never stored).
 *
 * HU-06 lets `confirm` take the screen a reevaluation was started from (`returnScreen`): the rules
 * need it to decide where to go back to and whether to say MSG-12 (the new measurement calculates a
 * lower stage; the attention keeps its stage). E-09 adds the history of measurements of P-13
 * (`loadHistory`, calculated, never stored). A later evaluation with no origin goes back to P-05, the
 * result, which is where the rules fall back to (R-RE-00).
 *
 * @author Jorge Vidal Orozco
 * @version 1.3.3
 */

import type { Reader, UnitOfWork } from '../../../core/database/unit-of-work';
import { createAppError } from '../../../core/errors/app-error';
import type { ItemMensaje, MotorPort, MotorState, ResultadoEvaluacion } from '../../../core/motor';
import type { Clock } from '../../../core/runtime/clock';
import type { IdGenerator } from '../../../core/runtime/id-generator';
import {
  ceilingIssuesOf,
  closureOf,
  engineDataOfDraft,
  fieldOfEngineKey,
  headOfStartChain,
  isCompleteDraft,
  isOpen,
  MAX_MEASUREMENTS,
  MAX_RULES_VERSION_LENGTH,
  newMeasurementEvent,
  patientDataOf,
  type Attention,
  type CeilingIssue,
  type ComplexityLevel,
  type EvaluationDraft,
  type EvaluationField,
  type MeasurementEvent,
  type PatientData,
  type RangeConfirmations,
} from '../domain';
import { readDiagnosis, type Diagnosis } from './diagnosis';
import { readHistory, type History } from './history';
import { readSeverity, type Severity } from './severity';
import type { AttentionRepository, ChangeRecorder, UpdatePreparer } from './ports';
import { patientEngineData, reconstructState } from './reconstruct-state';

// Códigos de los mensajes del motor que la pantalla ubica en su campo.
const MSG_REQUIRED = 'MSG-02';
const MSG_CROSS = 'MSG-05';
const MSG_TYPE = 'SYS-01';

const EVALUATION_SCREEN = 'P-03';
const SUMMARY_SCREEN = 'P-04';
const DIAGNOSIS_SCREEN = 'P-05';
// Avisos del motor de esta historia al reevaluar con la hemorragia ya confirmada: MSG-12 si el
// cálculo es menor (R-RE-02) y MSG-11 si el estadio sube (R-RE-01).
// Pantalla a la que vuelve una reevaluación sin origen conocido: el resultado del diagnóstico.
const FALLBACK_RETURN_SCREEN = 'P-05';
// MSG-12 ya no se dice desde V-52 (el estadio se recalcula); el tipo del aviso lo conserva.
type MsgReevaluation = 'MSG-12';
const MSG_STAGE_RAISED = 'MSG-11';
// Resultado con el que el motor cierra una atención desde P-05 (R-DX-06).
const NOT_MET_CLOSING = 'no_cumple';
// Mismo patrón que acepta el servidor para el paso de la atención.
const STEP_PATTERN = /^[A-Za-z0-9_.-]{1,40}$/;

export type EvaluationRangeWarning = {
  readonly field: EvaluationField;
  readonly value: number;
  // Texto de MSG-04 con el valor, la unidad y el rango.
  readonly text: string;
};

export type EvaluationIssues = {
  // Obligatorios sin dato (MSG-02).
  readonly missing: readonly EvaluationField[];
  // TAD no menor que TAS (MSG-05): la pantalla lo asocia a los dos campos.
  readonly crossError: boolean;
  // Valores que no son del tipo esperado (SYS-01).
  readonly typeErrors: readonly EvaluationField[];
  // Valores sobre un techo absoluto (D3-12): bloquean porque el servidor los rechazaría.
  readonly ceilings: readonly CeilingIssue[];
  // Avisos de rango (MSG-04) que esperan «Confirmar»; los ya confirmados no vuelven a salir.
  readonly rangeWarnings: readonly EvaluationRangeWarning[];
  // Textos de los errores del motor, para el aviso general de la pantalla.
  readonly messages: readonly string[];
};

export type AttentionError =
  | 'ATENCION_NO_ENCONTRADA'
  | 'ATENCION_CERRADA'
  | 'DATOS_PACIENTE_INCOMPLETOS'
  | 'LIMITE_DE_MEDICIONES';

export type ReviewResult =
  | { readonly ok: true; readonly shockIndex: number | null }
  | { readonly ok: false; readonly kind: 'unavailable' }
  | { readonly ok: false; readonly kind: 'attention'; readonly error: AttentionError }
  | { readonly ok: false; readonly kind: 'invalid'; readonly issues: EvaluationIssues };

export type EvaluationDerived = {
  readonly shockIndex: number | null;
  readonly diagnosticPositive: boolean | null;
  readonly calculatedStage: number | null;
  readonly massive: boolean;
  // Estadio de la atención antes y después de guardar esta medición (nulo: todavía sin estadio).
  // Nunca baja: con un cálculo menor, `stageAfter` es igual a `stageBefore` (CA-06.3).
  readonly stageBefore: number | null;
  readonly stageAfter: number | null;
  // Esta medición confirmó la HPP por primera vez (CA-06.6).
  readonly firstConfirmation: boolean;
};

// Aviso que el motor da al guardar una reevaluación, con su texto: MSG-12 (el estadio se mantiene) o
// MSG-11 (el estadio subió). Es lo que el usuario lee además del color del estadio (CA-06.10).
export type ReevaluationNotice = {
  readonly id: MsgReevaluation | typeof MSG_STAGE_RAISED;
  readonly text: string;
};

export type ConfirmResult =
  | {
      readonly ok: true;
      readonly measurementId: string;
      // Pantalla que decidió el motor (`P-05`, `P-07`, la de retorno de una reevaluación…).
      readonly next: string;
      readonly derived: EvaluationDerived;
      // MSG-12 si la reevaluación calculó un estadio menor al de la atención, MSG-11 si lo subió; vacío si no cambió.
      readonly notices: readonly ReevaluationNotice[];
    }
  | { readonly ok: false; readonly error: AttentionError | 'REGLAS_NO_DISPONIBLES' }
  | {
      readonly ok: false;
      readonly error: 'EVALUACION_INVALIDA';
      readonly issues: EvaluationIssues;
    };

export type DiagnosisView = {
  // Nulo mientras no haya un resultado que mostrar (CA-04.11).
  readonly diagnosis: Diagnosis | null;
  // La atención admite cambios (evaluar, reevaluar, cerrar).
  readonly open: boolean;
};

export type LoadDiagnosisResult =
  | { readonly ok: true; readonly view: DiagnosisView }
  | { readonly ok: false; readonly error: 'ATENCION_NO_ENCONTRADA' | 'REGLAS_NO_DISPONIBLES' };

export type SeverityView = {
  // Nulo mientras no haya un estadio que mostrar (CA-07.7).
  readonly severity: Severity | null;
  readonly open: boolean;
  // Nivel de la atención: decide qué ayudas de consulta ofrece P-06 (HU-08, CA-08.1, CA-08.2).
  readonly level: ComplexityLevel;
  // Estadio III sin el peso de la paciente: la app lo pide, porque la dosis de norepinefrina por kg lo
  // necesita (HUHPP_006, escenario 3). No bloquea nada.
  readonly weightMissing: boolean;
};

export type LoadSeverityResult =
  | { readonly ok: true; readonly view: SeverityView }
  | { readonly ok: false; readonly error: 'ATENCION_NO_ENCONTRADA' | 'REGLAS_NO_DISPONIBLES' };

export type HistoryView = {
  readonly history: History;
  // La atención admite cambios; una atención cerrada también se puede consultar.
  readonly open: boolean;
};

export type LoadHistoryResult =
  | { readonly ok: true; readonly view: HistoryView }
  | { readonly ok: false; readonly error: 'ATENCION_NO_ENCONTRADA' | 'REGLAS_NO_DISPONIBLES' };

export type CloseResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly error:
        | 'ATENCION_NO_ENCONTRADA'
        | 'ATENCION_CERRADA'
        | 'CIERRE_NO_PERMITIDO'
        | 'REGLAS_NO_DISPONIBLES';
    };

export type ShowResult =
  | {
      readonly ok: true;
      readonly notices: readonly { readonly id: string; readonly text: string }[];
    }
  | { readonly ok: false; readonly kind: 'unavailable' };

export type EvaluationInput = {
  readonly attentionId: string;
  readonly userId: string;
  readonly draft: EvaluationDraft;
  readonly confirmations: RangeConfirmations;
  // Pantalla del motor desde la que se empezó una reevaluación (`P-05`, `P-06`…): la regla de
  // reevaluación vuelve a ella. Vacío en la primera evaluación y cuando no hay de dónde volver.
  readonly returnScreen?: string | null;
};

export type CloseInput = {
  readonly attentionId: string;
  readonly userId: string;
};

export type ClinicalFlowService = {
  // IC = FC ÷ TAS con dos decimales, el mismo que usan las reglas; nulo si falta un dato o no hay reglas.
  readonly previewShockIndex: (heartRate: number | null, systolic: number | null) => number | null;
  // Avisos informativos de P-03 (MSG-06 con estimación visual): los decide el motor.
  readonly showEvaluation: (draft: EvaluationDraft) => ShowResult;
  // P-03 → P-04 sin escribir nada.
  readonly review: (input: EvaluationInput) => Promise<ReviewResult>;
  // P-04 → guarda. `afterSave` se llama una vez, después de confirmar la transacción.
  readonly confirm: (input: EvaluationInput, afterSave?: () => void) => Promise<ConfirmResult>;
  // Resultado del diagnóstico de P-05, calculado con las mediciones guardadas (nada se escribe). Se
  // puede leer también en una atención cerrada.
  readonly loadDiagnosis: (attentionId: string, userId: string) => Promise<LoadDiagnosisResult>;
  // Estadio de la hemorragia de P-06, calculado con las mediciones guardadas (nada se escribe). Se
  // puede leer también en una atención cerrada.
  readonly loadSeverity: (attentionId: string, userId: string) => Promise<LoadSeverityResult>;
  // Historial de mediciones de P-13, calculado con las mediciones guardadas (nada se escribe). Se
  // puede leer también en una atención cerrada y sin red.
  readonly loadHistory: (attentionId: string, userId: string) => Promise<LoadHistoryResult>;
  // P-05 B → «Cerrar atención» (R-DX-06): solo con el resultado «No cumple». `afterSave` se llama una
  // vez, después de confirmar la transacción.
  readonly closeAttention: (input: CloseInput, afterSave?: () => void) => Promise<CloseResult>;
};

export type ClinicalFlowDeps = {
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
    | 'appendMeasurement'
    | 'appendClosure'
  >;
  readonly reader: () => Promise<Reader>;
  readonly prepareUpdate: UpdatePreparer;
  readonly recordChange: ChangeRecorder;
  readonly ids: IdGenerator;
  readonly clock: Clock;
  // El motor se pide en cada llamada: carga y valida las reglas la primera vez y no al abrir la app.
  readonly motor: () => MotorState;
};

type Context = {
  readonly attention: Attention;
  readonly stateChanges: Awaited<ReturnType<AttentionRepository['stateChangesOf']>>;
  readonly startEvents: Awaited<ReturnType<AttentionRepository['startChainOf']>>;
  readonly auditEntries: Awaited<ReturnType<AttentionRepository['auditEntriesOf']>>;
  readonly measurements: readonly MeasurementEvent[];
  // Activaciones del equipo (HU-11): no cambian lo clínico, pero toda operación las lleva en el cuerpo.
  readonly activationEvents: Awaited<ReturnType<AttentionRepository['activationChainOf']>>;
  // Contactos con el Hospital Padrino (HU-13): tampoco cambian lo clínico y viajan en todo cuerpo.
  readonly contactEvents: Awaited<ReturnType<AttentionRepository['contactsOf']>>;
  // Pasos A-B-C (HU-14): tampoco cambian lo clínico del flujo y viajan en todo cuerpo.
  readonly treatmentEvents: Awaited<ReturnType<AttentionRepository['treatmentsOf']>>;
  readonly level: ComplexityLevel;
  readonly patient: PatientData;
};

// Un paso del motor (`P-05`) como paso de la atención (`P05`); si no cabe en el patrón se conserva el actual.
export const stepOfScreen = (screen: string, current: string | null): string | null => {
  const step = screen.replace(/-/g, '');
  return STEP_PATTERN.test(step) ? step : current;
};

const ownRatherThanForeign = (
  attention: Attention | null,
  userId: string,
): attention is Attention => attention !== null && attention.userId === userId;

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

// Campo de la app al que se refiere un nombre de campo del motor (el de los mensajes).
const fieldOfName = (motor: MotorPort, name: string): EvaluationField | null => {
  const key = motor.screenFields(EVALUATION_SCREEN).find((field) => field.name === name)?.key;
  return key === undefined ? null : fieldOfEngineKey(key);
};

const fieldsOfNames = (motor: MotorPort, joined: string): EvaluationField[] =>
  joined
    .split(', ')
    .map((name) => fieldOfName(motor, name))
    .filter((field): field is EvaluationField => field !== null);

const textParam = (item: ItemMensaje, key: string): string => {
  const value = item.params?.[key];
  return typeof value === 'string' ? value : '';
};

// Lo que el motor halló en la validación de P-03 → los problemas que la pantalla ubica en cada campo.
const issuesOf = (
  motor: MotorPort,
  result: ResultadoEvaluacion,
  ceilings: readonly CeilingIssue[],
): EvaluationIssues => {
  const errors = result.validacion.errores;
  const missing = errors
    .filter((item) => item.msg === MSG_REQUIRED)
    .flatMap((item) => fieldsOfNames(motor, textParam(item, 'campos')));
  const typeErrors = errors
    .filter((item) => item.msg === MSG_TYPE)
    .flatMap((item) => fieldsOfNames(motor, textParam(item, 'campo')));
  const rangeWarnings = result.validacion.pendientesConfirmacion.flatMap((pending) => {
    const field = fieldOfEngineKey(pending.clave);
    const name = motor
      .screenFields(EVALUATION_SCREEN)
      .find((item) => item.key === pending.clave)?.name;
    const warning = result.validacion.advertencias.find(
      (item) => item.params?.campo === name && item.params?.valor === pending.valor,
    );
    return field !== null && isNumber(pending.valor) && warning !== undefined
      ? [{ field, value: pending.valor, text: warning.texto }]
      : [];
  });
  return {
    missing,
    crossError: errors.some((item) => item.msg === MSG_CROSS),
    typeErrors,
    ceilings,
    rangeWarnings,
    messages: errors.map((item) => item.texto),
  };
};

export const createClinicalFlowService = ({
  unitOfWork,
  repository,
  reader,
  prepareUpdate,
  recordChange,
  ids,
  clock,
  motor: motorOf,
}: ClinicalFlowDeps): ClinicalFlowService => {
  // Lee lo guardado de la atención de este usuario; con `requireOpen` rechaza las cerradas.
  const readContext = async (
    attentionId: string,
    userId: string,
    requireOpen: boolean,
  ): Promise<
    | { readonly ok: true; readonly context: Context }
    | { readonly ok: false; readonly error: 'ATENCION_NO_ENCONTRADA' | 'ATENCION_CERRADA' }
  > => {
    const source = await reader();
    const attention = await repository.find(source, attentionId);
    // Una atención de otro usuario del equipo se trata como inexistente: no se revela ni se toca.
    if (!ownRatherThanForeign(attention, userId)) {
      return { ok: false, error: 'ATENCION_NO_ENCONTRADA' };
    }
    if (requireOpen && !isOpen(attention)) {
      return { ok: false, error: 'ATENCION_CERRADA' };
    }
    const startEvents = await repository.startChainOf(source, attentionId);
    const head = headOfStartChain(startEvents);
    if (head === null) {
      throw createAppError('storage', 'The start events of the attention are not a valid chain');
    }
    return {
      ok: true,
      context: {
        attention,
        stateChanges: await repository.stateChangesOf(source, attentionId),
        startEvents,
        auditEntries: await repository.auditEntriesOf(source, attentionId),
        measurements: await repository.measurementsOf(source, attentionId),
        activationEvents: await repository.activationChainOf(source, attentionId),
        contactEvents: await repository.contactsOf(source, attentionId),
        treatmentEvents: await repository.treatmentsOf(source, attentionId),
        level: head.complexity,
        patient: patientDataOf(head),
      },
    };
  };

  // Lee lo guardado y comprueba que la atención admite una medición (D3-24).
  const loadContext = async (
    attentionId: string,
    userId: string,
  ): Promise<
    | { readonly ok: true; readonly context: Context }
    | { readonly ok: false; readonly error: AttentionError }
  > => {
    const read = await readContext(attentionId, userId, true);
    if (!read.ok) {
      return read;
    }
    if (read.context.patient.birthDate === null) {
      return { ok: false, error: 'DATOS_PACIENTE_INCOMPLETOS' };
    }
    if (read.context.measurements.length >= MAX_MEASUREMENTS) {
      return { ok: false, error: 'LIMITE_DE_MEDICIONES' };
    }
    return read;
  };

  // P-03 / revisar_confirmar sobre el estado reconstruido, con lo digitado y lo ya confirmado.
  const evaluateReview = (
    motor: MotorPort,
    context: Context,
    draft: EvaluationDraft,
    confirmations: RangeConfirmations,
    now: number,
  ): ResultadoEvaluacion => {
    const base = reconstructState({
      motor,
      level: context.level,
      patient: context.patient,
      measurements: context.measurements,
    });
    return motor.evaluate(
      {
        ...base,
        pantalla: EVALUATION_SCREEN,
        ahora: now,
        datos: { ...patientEngineData(context.patient), ...engineDataOfDraft(draft) },
        confirmaciones: { ...confirmations },
      },
      EVALUATION_SCREEN,
      'revisar_confirmar',
      { registrarHistorial: false },
    );
  };

  const passed = (result: ResultadoEvaluacion): boolean =>
    !result.bloqueado && result.siguientePantalla === SUMMARY_SCREEN;

  return {
    previewShockIndex: (heartRate, systolic) => {
      const state = motorOf();
      if (
        state.status !== 'ready' ||
        heartRate === null ||
        systolic === null ||
        !Number.isInteger(heartRate) ||
        !Number.isInteger(systolic) ||
        heartRate <= 0 ||
        systolic <= 0
      ) {
        return null;
      }
      return state.motor.shockIndex(heartRate, systolic);
    },

    showEvaluation: (draft) => {
      const state = motorOf();
      if (state.status !== 'ready') {
        return { ok: false, kind: 'unavailable' };
      }
      const result = state.motor.evaluate(
        state.motor.newSession({ pantalla: EVALUATION_SCREEN, datos: engineDataOfDraft(draft) }),
        EVALUATION_SCREEN,
        'mostrar',
        { registrarHistorial: false },
      );
      return {
        ok: true,
        notices: result.alertas
          .filter((item) => item.severidad === 'info')
          .map((item) => ({ id: item.msg, text: item.texto })),
      };
    },

    review: async ({ attentionId, userId, draft, confirmations }) => {
      const state = motorOf();
      if (state.status !== 'ready') {
        return { ok: false, kind: 'unavailable' };
      }
      const loaded = await loadContext(attentionId, userId);
      if (!loaded.ok) {
        return { ok: false, kind: 'attention', error: loaded.error };
      }
      const ceilings = ceilingIssuesOf(draft);
      const result = evaluateReview(state.motor, loaded.context, draft, confirmations, clock.now());
      if (ceilings.length > 0 || !passed(result)) {
        return { ok: false, kind: 'invalid', issues: issuesOf(state.motor, result, ceilings) };
      }
      return {
        ok: true,
        shockIndex: state.motor.shockIndex(draft.heartRate ?? 0, draft.systolic ?? 0),
      };
    },

    confirm: async ({ attentionId, userId, draft, confirmations, returnScreen }, afterSave) => {
      if (userId.trim() === '') {
        throw createAppError('invalid-input', 'There is no user to attribute the measurement to');
      }
      const state = motorOf();
      const rulesVersion = state.status === 'ready' ? state.motor.rulesVersion : '';
      if (
        state.status !== 'ready' ||
        rulesVersion.trim() === '' ||
        rulesVersion.length > MAX_RULES_VERSION_LENGTH
      ) {
        return { ok: false, error: 'REGLAS_NO_DISPONIBLES' };
      }
      const motor = state.motor;
      const loaded = await loadContext(attentionId, userId);
      if (!loaded.ok) {
        return { ok: false, error: loaded.error };
      }
      const { context } = loaded;
      const now = clock.now();
      const offsetMin = clock.offsetMinutes();
      // Última defensa: la pantalla ya revisó, pero el servicio no guarda lo que el motor o el servidor rechazarían.
      const ceilings = ceilingIssuesOf(draft);
      const review = evaluateReview(motor, context, draft, confirmations, now);
      if (ceilings.length > 0 || !passed(review) || !isCompleteDraft(draft)) {
        return {
          ok: false,
          error: 'EVALUACION_INVALIDA',
          issues: issuesOf(motor, review, ceilings),
        };
      }
      // Una reevaluación recuerda de dónde salió: las reglas R-RE-02 y R-RE-03 vuelven a esa pantalla.
      // El estado del motor no se guarda entre pantallas, así que la pantalla de origen entra aquí.
      // Sin origen, una evaluación posterior a la confirmación vuelve al resultado (P-05).
      const backTo =
        returnScreen ??
        (review.estado.sesion.hpp_confirmada === true ? FALLBACK_RETURN_SCREEN : null);
      const decisionState =
        backTo === null
          ? review.estado
          : { ...review.estado, sesion: { ...review.estado.sesion, pantalla_retorno: backTo } };
      const decision = motor.evaluate(decisionState, SUMMARY_SCREEN, 'confirmar', {
        registrarHistorial: false,
      });
      const measurement = newMeasurementEvent({
        eventId: ids.uuid(),
        attentionId,
        userId,
        occurredAt: now,
        offsetMin,
        draft,
        rulesVersion,
      });
      const nextStep = stepOfScreen(decision.siguientePantalla, context.attention.currentStep);
      const updated: Attention = {
        ...context.attention,
        localRevision: context.attention.localRevision + 1,
        currentStep: nextStep,
      };
      // La huella se calcula antes: la transacción dura solo lo que tardan las escrituras.
      const change = await prepareUpdate({
        attention: updated,
        stateChanges: context.stateChanges,
        startEvents: context.startEvents,
        auditEntries: context.auditEntries,
        measurementEvents: [...context.measurements, measurement],
        activationEvents: context.activationEvents,
        contactEvents: context.contactEvents,
        treatmentEvents: context.treatmentEvents,
      });
      await unitOfWork.run(async (tx) => {
        await repository.appendMeasurement(tx, {
          attentionId,
          expectedRevision: context.attention.localRevision,
          nextStep,
          measurement,
        });
        await recordChange(tx, change);
      });
      try {
        afterSave?.();
      } catch {
        // Pedir el envío es un favor: lo guardado ya está y el motor reintenta solo.
      }
      const derivadas = decision.derivadas;
      const diagnostic = derivadas.diagnostico_positivo;
      const stage = derivadas.estadio_calculado;
      const stageBefore = review.estado.sesion.estadio_actual;
      const stageAfter = decision.estado.sesion.estadio_actual;
      // El estadio se recalcula con cada evaluación, hacia arriba o hacia abajo (V-52): si cambia, el
      // motor dice MSG-11 con el estadio nuevo y pasa al manejo de ese estadio.
      const changed = isNumber(stageBefore) && isNumber(stageAfter) && stageAfter !== stageBefore;
      const notice = changed
        ? decision.alertas.find((alert) => alert.msg === MSG_STAGE_RAISED)
        : undefined;
      return {
        ok: true,
        measurementId: measurement.eventId,
        next: decision.siguientePantalla,
        derived: {
          shockIndex: isNumber(derivadas.ic) ? derivadas.ic : null,
          diagnosticPositive: typeof diagnostic === 'boolean' ? diagnostic : null,
          calculatedStage: isNumber(stage) ? stage : null,
          massive: decision.estado.sesion.hemorragia_masiva,
          stageBefore: isNumber(stageBefore) ? stageBefore : null,
          stageAfter: isNumber(stageAfter) ? stageAfter : null,
          firstConfirmation:
            !review.estado.sesion.hpp_confirmada && decision.estado.sesion.hpp_confirmada,
        },
        notices: notice === undefined ? [] : [{ id: MSG_STAGE_RAISED, text: notice.texto }],
      };
    },

    loadDiagnosis: async (attentionId, userId) => {
      const read = await readContext(attentionId, userId, false);
      if (!read.ok) {
        return { ok: false, error: 'ATENCION_NO_ENCONTRADA' };
      }
      const { context } = read;
      const open = isOpen(context.attention);
      // Sin mediciones no hay nada que calcular, ni hacen falta las reglas (CA-04.11).
      if (context.measurements.length === 0) {
        return { ok: true, view: { diagnosis: null, open } };
      }
      const state = motorOf();
      if (state.status !== 'ready') {
        return { ok: false, error: 'REGLAS_NO_DISPONIBLES' };
      }
      const rebuilt = reconstructState({
        motor: state.motor,
        level: context.level,
        patient: context.patient,
        measurements: context.measurements,
      });
      return {
        ok: true,
        view: {
          diagnosis: readDiagnosis({
            motor: state.motor,
            state: rebuilt,
            measurements: context.measurements,
          }),
          open,
        },
      };
    },

    loadSeverity: async (attentionId, userId) => {
      const read = await readContext(attentionId, userId, false);
      if (!read.ok) {
        return { ok: false, error: 'ATENCION_NO_ENCONTRADA' };
      }
      const { context } = read;
      const open = isOpen(context.attention);
      // Sin mediciones no hay estadio que calcular, ni hacen falta las reglas (CA-07.7).
      if (context.measurements.length === 0) {
        return {
          ok: true,
          view: { severity: null, open, level: context.level, weightMissing: false },
        };
      }
      const state = motorOf();
      if (state.status !== 'ready') {
        return { ok: false, error: 'REGLAS_NO_DISPONIBLES' };
      }
      const rebuilt = reconstructState({
        motor: state.motor,
        level: context.level,
        patient: context.patient,
        measurements: context.measurements,
      });
      const severity = readSeverity({
        motor: state.motor,
        state: rebuilt,
        measurements: context.measurements,
      });
      return {
        ok: true,
        view: {
          level: context.level,
          severity,
          open,
          weightMissing: severity?.stage === 3 && context.patient.weightTenthsKg === null,
        },
      };
    },

    loadHistory: async (attentionId, userId) => {
      const read = await readContext(attentionId, userId, false);
      if (!read.ok) {
        return { ok: false, error: 'ATENCION_NO_ENCONTRADA' };
      }
      const { context } = read;
      const open = isOpen(context.attention);
      // Sin mediciones no hay historial que calcular, ni hacen falta las reglas.
      if (context.measurements.length === 0) {
        return { ok: true, view: { history: { rows: [], steps: [] }, open } };
      }
      const state = motorOf();
      if (state.status !== 'ready') {
        return { ok: false, error: 'REGLAS_NO_DISPONIBLES' };
      }
      const rebuilt = reconstructState({
        motor: state.motor,
        level: context.level,
        patient: context.patient,
        measurements: context.measurements,
      });
      return {
        ok: true,
        view: {
          history: readHistory({ state: rebuilt, measurements: context.measurements }),
          open,
        },
      };
    },

    closeAttention: async ({ attentionId, userId }, afterSave) => {
      const read = await readContext(attentionId, userId, true);
      if (!read.ok) {
        return { ok: false, error: read.error };
      }
      const state = motorOf();
      if (state.status !== 'ready') {
        return { ok: false, error: 'REGLAS_NO_DISPONIBLES' };
      }
      const { context } = read;
      const rebuilt = reconstructState({
        motor: state.motor,
        level: context.level,
        patient: context.patient,
        measurements: context.measurements,
      });
      // El motor decide si se puede cerrar: solo con el resultado «No cumple» (R-DX-06, V-34).
      const decision = state.motor.evaluate(
        { ...rebuilt, pantalla: DIAGNOSIS_SCREEN },
        DIAGNOSIS_SCREEN,
        'cerrar_atencion',
        { registrarHistorial: false },
      );
      if (
        !decision.estado.sesion.cerrada ||
        decision.estado.sesion.resultado_cierre !== NOT_MET_CLOSING
      ) {
        return { ok: false, error: 'CIERRE_NO_PERMITIDO' };
      }
      // La hora de cierre nunca es anterior a la apertura (el servidor lo exige y el repositorio lo vigila).
      const closure = closureOf({
        attention: context.attention,
        stateChanges: context.stateChanges,
        stateId: ids.uuid(),
        userId,
        now: Math.max(clock.now(), context.attention.openedAt),
        offsetMin: clock.offsetMinutes(),
      });
      if (closure === null) {
        return { ok: false, error: 'ATENCION_CERRADA' };
      }
      const change = await prepareUpdate({
        attention: closure.attention,
        stateChanges: [...context.stateChanges, closure.stateChange],
        startEvents: context.startEvents,
        auditEntries: context.auditEntries,
        measurementEvents: context.measurements,
        activationEvents: context.activationEvents,
        contactEvents: context.contactEvents,
        treatmentEvents: context.treatmentEvents,
      });
      await unitOfWork.run(async (tx) => {
        await repository.appendClosure(tx, {
          attentionId,
          expectedRevision: context.attention.localRevision,
          closed: closure.attention,
          stateChange: closure.stateChange,
        });
        await recordChange(tx, change);
      });
      try {
        afterSave?.();
      } catch {
        // Pedir el envío es un favor: lo guardado ya está y el motor reintenta solo.
      }
      return { ok: true };
    },
  };
};
