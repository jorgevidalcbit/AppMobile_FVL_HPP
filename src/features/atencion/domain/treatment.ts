/**
 * Steps A to E of the stage protocol, their medicines and the second-line measures (HU-14, HU-15 and
 * HU-16, P-08 and P-09). Each press of «Hecho» saves ONE immutable event with the hour the device read
 * (the user never types it): the step, the medicine, the measure, the route of the misoprostol and, for
 * medicines, the number of the administration. The causes of the 4T differential diagnosis (HU-15) are
 * saved as a SELECTION: every change of the selection is a new event with the whole set of causes marked
 * after the change (it may be empty) and the last one by hour is the one that stands; a selection is
 * never voided (the «Hecho» of step D is). A
 * mistake is never erased: a correction is a NEW event that points at the wrong one and voids it, with
 * its own hour (CA-14.13). The state of the screen (what is done, how many doses) is calculated from
 * the events, never stored. The dose is the protocol's and is shown, not typed or saved (D14-05).
 * The event carries no data of the patient.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import { compareEvents } from './clinical-event';

// Cuántos eventos admite una atención; el servidor admite los mismos (`MAXIMO_ACTUACIONES`).
export const MAX_TREATMENT_EVENTS = 200;

export const TREATMENT_ITEMS = [
  'AIRWAY',
  'VENTILATION',
  'IV_ACCESS',
  'FLUID_BOLUS',
  'OXYTOCIN',
  'METHYLERGONOVINE',
  'MISOPROSTOL',
  'TRANEXAMIC_ACID',
  'LAB_REQUEST',
  'UTERINE_MASSAGE',
  // D: el «Hecho» del diagnóstico diferencial 4T y la selección de sus causas (HU-15); E: evitar la hipotermia.
  'DIAGNOSIS_4T',
  'CAUSES_4T',
  'AVOID_HYPOTHERMIA',
  // Medidas de segunda línea ante «NO hay control del sangrado» (HU-16, P-09).
  'TANN',
  'AORTIC_COMPRESSION',
  'HEMOSTATIC_BALLOON',
] as const;

export type TreatmentItem = (typeof TREATMENT_ITEMS)[number];

export const isTreatmentItem = (value: unknown): value is TreatmentItem =>
  typeof value === 'string' && (TREATMENT_ITEMS as readonly string[]).includes(value);

// Un paso se hace una vez; un medicamento se puede administrar más de una vez (cada dosis es un evento).
export const MEDICINES = [
  'OXYTOCIN',
  'METHYLERGONOVINE',
  'MISOPROSTOL',
  'TRANEXAMIC_ACID',
] as const satisfies readonly TreatmentItem[];

export type Medicine = (typeof MEDICINES)[number];

export const isMedicine = (item: TreatmentItem): item is Medicine =>
  (MEDICINES as readonly TreatmentItem[]).includes(item);

// A: vía aérea · B: oximetría y ventilación · C: accesos, líquidos, uterotónicos, ácido tranexámico, paraclínicos
// y masaje (y, en estadio III, el TANN y la compresión de la aorta, HU-16) · D: diagnóstico 4T · E: hipotermia.
export const STEP_LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;

export type StepLetter = (typeof STEP_LETTERS)[number];

export const LETTER_OF_ITEM: Readonly<Record<TreatmentItem, StepLetter>> = {
  AIRWAY: 'A',
  VENTILATION: 'B',
  IV_ACCESS: 'C',
  FLUID_BOLUS: 'C',
  OXYTOCIN: 'C',
  METHYLERGONOVINE: 'C',
  MISOPROSTOL: 'C',
  TRANEXAMIC_ACID: 'C',
  LAB_REQUEST: 'C',
  UTERINE_MASSAGE: 'C',
  DIAGNOSIS_4T: 'D',
  CAUSES_4T: 'D',
  AVOID_HYPOTHERMIA: 'E',
  TANN: 'C',
  AORTIC_COMPRESSION: 'C',
  HEMOSTATIC_BALLOON: 'C',
};

// Las medidas de segunda línea (HU-16): TANN → compresión externa de la aorta → balón hemostático (RN-16.1).
export const SECOND_LINE_ITEMS = [
  'TANN',
  'AORTIC_COMPRESSION',
  'HEMOSTATIC_BALLOON',
] as const satisfies readonly TreatmentItem[];

export type SecondLineItem = (typeof SECOND_LINE_ITEMS)[number];

export const isSecondLineItem = (item: TreatmentItem): item is SecondLineItem =>
  (SECOND_LINE_ITEMS as readonly TreatmentItem[]).includes(item);

// Las causas del diagnóstico diferencial 4T, en el orden del catálogo (también el de la huella).
export const CAUSES_4T = ['TONE', 'TRAUMA', 'TISSUE', 'THROMBIN'] as const;

export type Cause4T = (typeof CAUSES_4T)[number];

export const isCause4T = (value: unknown): value is Cause4T =>
  typeof value === 'string' && (CAUSES_4T as readonly string[]).includes(value);

// Las causas en el orden del catálogo y sin repetir.
export const sortedCauses = (causes: readonly Cause4T[]): readonly Cause4T[] =>
  CAUSES_4T.filter((cause) => causes.includes(cause));

// La clave con que el motor conoce cada elemento de P-08 y P-09 (campos `P08-E01` a `P08-E13` y `P09-E01`
// a `P09-E03`). La selección de causas no tiene clave: el motor solo la preselecciona.
export const ENGINE_KEY_OF_ITEM: Readonly<Partial<Record<TreatmentItem, string>>> = {
  AIRWAY: 'via_aerea',
  VENTILATION: 'oximetria_ventilacion',
  IV_ACCESS: 'accesos_venosos',
  FLUID_BOLUS: 'bolo_liquidos',
  OXYTOCIN: 'oxitocina',
  METHYLERGONOVINE: 'metilergonovina',
  MISOPROSTOL: 'misoprostol',
  TRANEXAMIC_ACID: 'acido_tranexamico',
  LAB_REQUEST: 'solicitud_paraclinicos_p08',
  UTERINE_MASSAGE: 'masaje_uterino',
  DIAGNOSIS_4T: 'dx_4t',
  AVOID_HYPOTHERMIA: 'evite_hipotermia',
  TANN: 'tann',
  AORTIC_COMPRESSION: 'compresion_aorta',
  HEMOSTATIC_BALLOON: 'balon_hemostatico',
};

// El misoprostol pide la vía: una dosis por vía (V-38, supuesto).
export const MISOPROSTOL_ROUTES = ['SUBLINGUAL', 'INTRARRECTAL'] as const;

export type MisoprostolRoute = (typeof MISOPROSTOL_ROUTES)[number];

export const isMisoprostolRoute = (value: unknown): value is MisoprostolRoute =>
  typeof value === 'string' && (MISOPROSTOL_ROUTES as readonly string[]).includes(value);

// El motivo con que se anula un registro equivocado: fijo, sin texto libre (el servidor lo exige igual).
export const TREATMENT_VOID_REASON = 'ERROR_DE_REGISTRO';

export type TreatmentEvent = {
  readonly eventId: string;
  readonly attentionId: string;
  readonly occurredAt: number;
  readonly offsetMin: number;
  readonly userId: string;
  readonly item: TreatmentItem;
  // Solo el misoprostol lleva vía.
  readonly route: MisoprostolRoute | null;
  // Número de la administración de ese medicamento (1, 2, …); nulo en los pasos.
  readonly ordinal: number | null;
  // Solo la selección de causas 4T: las causas marcadas tras el cambio, en el orden del catálogo (vacía si
  // se desmarcaron todas); nulo en todo lo demás, incluido el «Hecho» del paso D.
  readonly causes: readonly Cause4T[] | null;
  // Nulo en un registro; en una anulación, el registro equivocado al que anula.
  readonly correctsEventId: string | null;
  // Orden de inserción; nulo mientras el evento no se ha guardado.
  readonly recordedSeq: number | null;
};

export type NewTreatmentMarkInput = {
  readonly eventId: string;
  readonly attentionId: string;
  readonly userId: string;
  readonly occurredAt: number;
  readonly offsetMin: number;
  readonly item: TreatmentItem;
  readonly route: MisoprostolRoute | null;
  readonly ordinal: number | null;
  // Solo la selección de causas 4T (`CAUSES_4T`); se guarda en el orden del catálogo y sin repetir.
  readonly causes?: readonly Cause4T[];
};

export const newTreatmentMark = (input: NewTreatmentMarkInput): TreatmentEvent => ({
  eventId: input.eventId,
  attentionId: input.attentionId,
  occurredAt: input.occurredAt,
  offsetMin: input.offsetMin,
  userId: input.userId,
  item: input.item,
  route: input.route,
  ordinal: input.ordinal,
  causes: input.causes === undefined ? null : sortedCauses(input.causes),
  correctsEventId: null,
  recordedSeq: null,
});

export type NewTreatmentVoidInput = {
  readonly eventId: string;
  readonly target: TreatmentEvent;
  readonly userId: string;
  readonly occurredAt: number;
  readonly offsetMin: number;
};

// La anulación repite el elemento, la vía y el número del registro equivocado y lo señala.
export const newTreatmentVoid = (input: NewTreatmentVoidInput): TreatmentEvent => ({
  eventId: input.eventId,
  attentionId: input.target.attentionId,
  occurredAt: input.occurredAt,
  offsetMin: input.offsetMin,
  userId: input.userId,
  item: input.target.item,
  route: input.target.route,
  ordinal: input.target.ordinal,
  causes: null,
  correctsEventId: input.target.eventId,
  recordedSeq: null,
});

export const isVoid = (event: TreatmentEvent): boolean => event.correctsEventId !== null;

// Los registros (no las anulaciones) que nadie anuló, en orden de hora.
export const activeMarksOf = (
  events: readonly TreatmentEvent[],
  item?: TreatmentItem,
): readonly TreatmentEvent[] => {
  const voided = new Set(
    events.flatMap((event) => (event.correctsEventId === null ? [] : [event.correctsEventId])),
  );
  return events
    .filter(
      (event) =>
        event.correctsEventId === null &&
        !voided.has(event.eventId) &&
        (item === undefined || event.item === item),
    )
    .sort(compareEvents);
};

// Cuántas veces vale un elemento hoy (las dosis que nadie anuló).
export const activeCountOf = (events: readonly TreatmentEvent[], item: TreatmentItem): number =>
  activeMarksOf(events, item).length;

// El número de la próxima administración de un medicamento: sigue al mayor ya usado, anulado o no,
// para que dos registros de una atención nunca repitan número. Los pasos no llevan número.
export const nextOrdinalOf = (
  events: readonly TreatmentEvent[],
  item: TreatmentItem,
): number | null => {
  if (!isMedicine(item)) {
    return null;
  }
  const used = events
    .filter((event) => event.correctsEventId === null && event.item === item)
    .map((event) => event.ordinal ?? 0);
  return Math.max(0, ...used) + 1;
};

// Un registro se puede anular si existe, es un registro y todavía nadie lo anuló. Una selección de causas
// 4T no se anula: se cambia con otra selección (la última vale).
export const findVoidable = (
  events: readonly TreatmentEvent[],
  eventId: string,
): TreatmentEvent | null =>
  activeMarksOf(events).find(
    (event) => event.eventId === eventId && event.item !== 'CAUSES_4T',
  ) ?? null;

// Las causas 4T que valen hoy: las de la última selección por hora; nulo si nunca se eligió ninguna.
export const latestCausesOf = (events: readonly TreatmentEvent[]): readonly Cause4T[] | null =>
  activeMarksOf(events, 'CAUSES_4T').at(-1)?.causes ?? null;

export const sameCauses = (a: readonly Cause4T[], b: readonly Cause4T[]): boolean =>
  a.length === b.length && sortedCauses(a).every((cause, index) => cause === sortedCauses(b)[index]);

export type EngineMarkings = {
  // Un elemento marcado es `true`; uno sin marcar no aparece (el motor lo toma como sin responder).
  readonly datos: Readonly<Record<string, boolean>>;
  // Hora del primer registro vigente de cada elemento marcado, como la estampa el motor.
  readonly marcas: Readonly<Record<string, number>>;
};

// Lo que el motor lee en P-08 de lo ya registrado.
export const engineMarkingsOf = (events: readonly TreatmentEvent[]): EngineMarkings => {
  const datos: Record<string, boolean> = {};
  const marcas: Record<string, number> = {};
  for (const mark of activeMarksOf(events)) {
    const key = ENGINE_KEY_OF_ITEM[mark.item];
    if (key === undefined) {
      continue;
    }
    datos[key] = true;
    // Las marcas llegan ordenadas por hora: la primera de cada elemento es la que queda.
    marcas[key] ??= mark.occurredAt;
  }
  return { datos, marcas };
};
