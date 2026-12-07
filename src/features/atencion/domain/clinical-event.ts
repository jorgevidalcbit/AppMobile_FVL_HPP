/**
 * Immutable clinical events and visit state changes. An event is never edited:
 * a correction is a new event that points to the original with a reason. Up to HU-03 the app
 * writes `HPP_INICIO` (the start and its corrections with the basic data of the patient) and
 * `HPP_MEDICION` (one per confirmed evaluation, never corrected) and, from HU-11, `HPP_ACTIVACION`
 * (the team and its leader, a chain of corrections like the start); later units add the other classes.
 *
 * @author Jorge Vidal Orozco
 * @version 1.3.0
 */

import type { CompleteDraft } from './evaluation-draft';
import { hemoglobinStateOf } from './hemoglobin';
import type { ComplexityLevel } from './complexity-level';
import type {
  BleedingMethod,
  BleedingTime,
  CapillaryRefill,
  Consciousness,
  HemoglobinState,
  SkinColor,
} from './measurement-fields';

export const CLINICAL_EVENT_CLASSES = [
  'HPP_INICIO',
  'HPP_MEDICION',
  'HPP_DECISION',
  'HPP_ACTIVACION',
  'HPP_TAPONAMIENTO',
  'HPP_CONTROL',
  'HPP_AVANZADO',
  'HPP_ESTIMACION',
] as const;

export type ClinicalEventClass = (typeof CLINICAL_EVENT_CLASSES)[number];

export type ClinicalEvent = {
  readonly eventId: string;
  readonly attentionId: string;
  readonly class: ClinicalEventClass;
  readonly occurredAt: number;
  readonly offsetMin: number;
  readonly userId: string;
  readonly parameterVersionId: string | null;
  readonly contentVersionId: string | null;
  readonly correctsEventId: string | null;
  readonly correctionReason: string | null;
  // Orden de inserción local; lo asigna la base al guardar (vacío antes).
  readonly recordedSeq: number | null;
};

export type StartEvent = ClinicalEvent & {
  readonly class: 'HPP_INICIO';
  readonly complexity: ComplexityLevel;
  // Datos básicos de la paciente (HU-02): vacíos en el evento original de HU-01. Cada evento de
  // corrección lleva los dos datos completos; el vigente es el del último evento de la cadena.
  readonly birthDate: string | null;
  readonly weightTenthsKg: number | null;
};

// Motivos que el sistema pone a las correcciones del inicio (D2-02): el usuario no escribe motivo.
export const START_REASON_INITIAL_DATA = 'DATOS_INICIALES';
export const START_REASON_DATA_CHANGE = 'CAMBIO_DE_DATOS';

export const MAX_CORRECTION_REASON_LENGTH = 250;

export type NewStartEventInput = {
  readonly eventId: string;
  readonly attentionId: string;
  readonly userId: string;
  readonly occurredAt: number;
  readonly offsetMin: number;
  readonly complexity: ComplexityLevel;
};

export const newStartEvent = (input: NewStartEventInput): StartEvent => ({
  eventId: input.eventId,
  attentionId: input.attentionId,
  class: 'HPP_INICIO',
  occurredAt: input.occurredAt,
  offsetMin: input.offsetMin,
  userId: input.userId,
  parameterVersionId: null,
  contentVersionId: null,
  correctsEventId: null,
  correctionReason: null,
  recordedSeq: null,
  complexity: input.complexity,
  birthDate: null,
  weightTenthsKg: null,
});

export type NewStartCorrectionInput = {
  readonly eventId: string;
  // La cabeza actual de la cadena de inicio: el evento que esta corrección reemplaza.
  readonly head: StartEvent;
  readonly userId: string;
  readonly occurredAt: number;
  readonly offsetMin: number;
  readonly birthDate: string | null;
  readonly weightTenthsKg: number | null;
};

// Corrección del inicio con los datos básicos: copia el nivel (no cambia en la cadena, CA-01.6) y
// el motivo es `DATOS_INICIALES` si reemplaza al evento original y `CAMBIO_DE_DATOS` si no.
export const newStartCorrection = (input: NewStartCorrectionInput): StartEvent => ({
  eventId: input.eventId,
  attentionId: input.head.attentionId,
  class: 'HPP_INICIO',
  occurredAt: input.occurredAt,
  offsetMin: input.offsetMin,
  userId: input.userId,
  parameterVersionId: null,
  contentVersionId: null,
  correctsEventId: input.head.eventId,
  correctionReason:
    input.head.correctsEventId === null ? START_REASON_INITIAL_DATA : START_REASON_DATA_CHANGE,
  recordedSeq: null,
  complexity: input.head.complexity,
  birthDate: input.birthDate,
  weightTenthsKg: input.weightTenthsKg,
});

// Evaluación clínica confirmada (HU-03): lo que se digitó y la versión de las reglas con que se
// confirmó. El IC, el resultado, el criterio y el estadio NO se guardan: se recalculan con el
// motor (D3-07). Nunca se corrige (`correctsEventId` vacío) y no tiene versión de parámetros
// ni de contenido hasta que HU-24 publique el catálogo. No hay frecuencia respiratoria (CA-03.8).
export type MeasurementEvent = ClinicalEvent & {
  readonly class: 'HPP_MEDICION';
  readonly parameterVersionId: null;
  readonly contentVersionId: null;
  readonly correctsEventId: null;
  readonly correctionReason: null;
  readonly bleedingMl: number;
  readonly method: BleedingMethod | null;
  readonly bleedingTime: BleedingTime;
  readonly abnormalUterineTone: boolean | null;
  readonly systolic: number;
  readonly diastolic: number;
  readonly heartRate: number;
  // Décimas de °C (36,7 °C es 367).
  readonly temperatureTenthsC: number | null;
  readonly consciousness: Consciousness | null;
  readonly skinColor: SkinColor | null;
  readonly capillaryRefill: CapillaryRefill | null;
  readonly hemoglobinState: HemoglobinState | null;
  // Décimas de g/dL (9,5 g/dL es 95).
  readonly hemoglobinTenthsGdl: number | null;
  readonly collapseOrCoagulopathy: boolean | null;
  // Versión del conjunto de reglas con que se confirmó (CA-E08.4).
  readonly rulesVersion: string;
};

export type NewMeasurementInput = {
  readonly eventId: string;
  readonly attentionId: string;
  readonly userId: string;
  readonly occurredAt: number;
  readonly offsetMin: number;
  readonly draft: CompleteDraft;
  readonly rulesVersion: string;
};

// La casilla de hemoglobina que se guarda es la que sale junto con el valor exacto (D3-14).
export const newMeasurementEvent = (input: NewMeasurementInput): MeasurementEvent => ({
  eventId: input.eventId,
  attentionId: input.attentionId,
  class: 'HPP_MEDICION',
  occurredAt: input.occurredAt,
  offsetMin: input.offsetMin,
  userId: input.userId,
  parameterVersionId: null,
  contentVersionId: null,
  correctsEventId: null,
  correctionReason: null,
  recordedSeq: null,
  bleedingMl: input.draft.bleedingMl,
  method: input.draft.method,
  bleedingTime: input.draft.bleedingTime,
  abnormalUterineTone: input.draft.abnormalUterineTone,
  systolic: input.draft.systolic,
  diastolic: input.draft.diastolic,
  heartRate: input.draft.heartRate,
  temperatureTenthsC: input.draft.temperatureTenthsC,
  consciousness: input.draft.consciousness,
  skinColor: input.draft.skinColor,
  capillaryRefill: input.draft.capillaryRefill,
  hemoglobinState: hemoglobinStateOf({
    manualState: input.draft.hemoglobinState,
    tenthsGdl: input.draft.hemoglobinTenthsGdl,
  }),
  hemoglobinTenthsGdl: input.draft.hemoglobinTenthsGdl,
  collapseOrCoagulopathy: input.draft.collapseOrCoagulopathy,
  rulesVersion: input.rulesVersion,
});

// Activación del equipo (HU-11): si el equipo ya quedó definido en sus posiciones y quién lo lidera
// (texto libre opcional). Cada guardado es un evento nuevo que corrige a la cabeza de la cadena; el
// primero no corrige a ninguno. No lleva versión de parámetros ni de contenido hasta que HU-24
// publique el catálogo.
export type ActivationEvent = ClinicalEvent & {
  readonly class: 'HPP_ACTIVACION';
  readonly parameterVersionId: null;
  readonly contentVersionId: null;
  readonly teamDefined: boolean;
  readonly leader: string | null;
};

// Motivos que el sistema pone a las correcciones de la activación (D11-03): el usuario no escribe motivo.
export const ACTIVATION_REASON_TEAM_DEFINED = 'EQUIPO_DEFINIDO';
export const ACTIVATION_REASON_LEADER_CHANGE = 'CAMBIO_DE_LIDER';

export type NewActivationEventInput = {
  readonly eventId: string;
  readonly attentionId: string;
  readonly userId: string;
  readonly occurredAt: number;
  readonly offsetMin: number;
  readonly teamDefined: boolean;
  readonly leader: string | null;
};

// Primer evento de activación de la atención: no corrige a ninguno.
export const newActivationEvent = (input: NewActivationEventInput): ActivationEvent => ({
  eventId: input.eventId,
  attentionId: input.attentionId,
  class: 'HPP_ACTIVACION',
  occurredAt: input.occurredAt,
  offsetMin: input.offsetMin,
  userId: input.userId,
  parameterVersionId: null,
  contentVersionId: null,
  correctsEventId: null,
  correctionReason: null,
  recordedSeq: null,
  teamDefined: input.teamDefined,
  leader: input.leader,
});

export type NewActivationCorrectionInput = {
  readonly eventId: string;
  // La cabeza actual de la cadena de activación: el evento que esta corrección reemplaza.
  readonly head: ActivationEvent;
  readonly userId: string;
  readonly occurredAt: number;
  readonly offsetMin: number;
  readonly teamDefined: boolean;
  readonly leader: string | null;
};

// El motivo es `EQUIPO_DEFINIDO` si con este guardado el equipo pasa a definido y `CAMBIO_DE_LIDER` si no.
export const newActivationCorrection = (input: NewActivationCorrectionInput): ActivationEvent => ({
  eventId: input.eventId,
  attentionId: input.head.attentionId,
  class: 'HPP_ACTIVACION',
  occurredAt: input.occurredAt,
  offsetMin: input.offsetMin,
  userId: input.userId,
  parameterVersionId: null,
  contentVersionId: null,
  correctsEventId: input.head.eventId,
  correctionReason:
    !input.head.teamDefined && input.teamDefined
      ? ACTIVATION_REASON_TEAM_DEFINED
      : ACTIVATION_REASON_LEADER_CHANGE,
  recordedSeq: null,
  teamDefined: input.teamDefined,
  leader: input.leader,
});

// Dos eventos se ordenan por hora y, si empatan, por identificador (resultado independiente del orden de inserción).
export const compareEvents = (
  first: Pick<ClinicalEvent, 'occurredAt' | 'eventId'>,
  second: Pick<ClinicalEvent, 'occurredAt' | 'eventId'>,
): number => {
  if (first.occurredAt !== second.occurredAt) {
    return first.occurredAt - second.occurredAt;
  }
  if (first.eventId === second.eventId) {
    return 0;
  }
  return first.eventId < second.eventId ? -1 : 1;
};

export const VISIT_STATES = ['OPEN', 'PAUSED', 'RESUMED', 'CLOSED'] as const;

export type VisitState = (typeof VISIT_STATES)[number];

export type VisitStateChange = {
  readonly id: string;
  readonly attentionId: string;
  readonly ord: number;
  readonly state: VisitState;
  readonly occurredAt: number;
  readonly offsetMin: number;
  readonly userId: string;
  readonly reason: string | null;
  readonly continuesAttention: boolean | null;
};

export const isVisitState = (value: unknown): value is VisitState =>
  VISIT_STATES.some((state) => state === value);
