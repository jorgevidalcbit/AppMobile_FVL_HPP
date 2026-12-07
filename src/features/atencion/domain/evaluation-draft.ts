/**
 * What the person has typed in P-03 (HU-03): the 14 fields of a measurement, all of them optional
 * while typing. The draft lives in memory between P-03 and P-04 (D3-09); only a confirmation turns
 * it into an immutable `MeasurementEvent`. Numbers are already numbers here: the text of the
 * fields is read by `readWholeNumber` and `readTenths` before it reaches the draft.
 *
 * `hemoglobinState` is the MANUAL choice of the boxes; the state that is saved is the one that
 * `hemoglobinStateOf` gives together with the exact value (D3-14).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type {
  BleedingMethod,
  BleedingTime,
  CapillaryRefill,
  Consciousness,
  HemoglobinState,
  SkinColor,
} from './measurement-fields';

export type EvaluationDraft = {
  readonly bleedingMl: number | null;
  readonly method: BleedingMethod | null;
  readonly bleedingTime: BleedingTime | null;
  readonly abnormalUterineTone: boolean | null;
  readonly systolic: number | null;
  readonly diastolic: number | null;
  readonly heartRate: number | null;
  readonly temperatureTenthsC: number | null;
  readonly consciousness: Consciousness | null;
  readonly skinColor: SkinColor | null;
  readonly capillaryRefill: CapillaryRefill | null;
  readonly hemoglobinState: HemoglobinState | null;
  readonly hemoglobinTenthsGdl: number | null;
  readonly collapseOrCoagulopathy: boolean | null;
};

// Un campo de la evaluación, por su nombre en la app.
export type EvaluationField = keyof EvaluationDraft;

export const EMPTY_DRAFT: EvaluationDraft = {
  bleedingMl: null,
  method: null,
  bleedingTime: null,
  abnormalUterineTone: null,
  systolic: null,
  diastolic: null,
  heartRate: null,
  temperatureTenthsC: null,
  consciousness: null,
  skinColor: null,
  capillaryRefill: null,
  hemoglobinState: null,
  hemoglobinTenthsGdl: null,
  collapseOrCoagulopathy: null,
};

// Un borrador con los cinco datos obligatorios (VAL-06): volumen, tiempo, TAS, TAD y FC.
export type CompleteDraft = EvaluationDraft & {
  readonly bleedingMl: number;
  readonly bleedingTime: BleedingTime;
  readonly systolic: number;
  readonly diastolic: number;
  readonly heartRate: number;
};

export const isCompleteDraft = (draft: EvaluationDraft): draft is CompleteDraft =>
  draft.bleedingMl !== null &&
  draft.bleedingTime !== null &&
  draft.systolic !== null &&
  draft.diastolic !== null &&
  draft.heartRate !== null;

// Lo que el usuario confirmó ante un aviso de rango (MSG-04): por clave del motor, el valor
// confirmado. Si el valor cambia, la confirmación deja de valer y se vuelve a pedir.
export type RangeConfirmations = Readonly<Record<string, string | number | boolean | null>>;

export type NumberReading =
  | { readonly kind: 'empty' }
  | { readonly kind: 'invalid' }
  | { readonly kind: 'ok'; readonly value: number };

// Hasta diez dígitos: más no cabe en ningún campo y evita números fuera del entero seguro.
const WHOLE_NUMBER = /^\d{1,10}$/;
// Hasta ocho dígitos enteros y, si hay separador, exactamente un decimal; coma o punto.
const ONE_DECIMAL = /^(\d{1,8})(?:[.,](\d))?$/;

// Entero sin signo (volumen, TAS, TAD, FC).
export const readWholeNumber = (text: string): NumberReading => {
  const value = text.trim();
  if (value === '') {
    return { kind: 'empty' };
  }
  return WHOLE_NUMBER.test(value) ? { kind: 'ok', value: Number(value) } : { kind: 'invalid' };
};

// Número con a lo más un decimal (temperatura, hemoglobina), en décimas: «36,7» es 367.
export const readTenths = (text: string): NumberReading => {
  const value = text.trim();
  if (value === '') {
    return { kind: 'empty' };
  }
  const parts = ONE_DECIMAL.exec(value);
  if (!parts) {
    return { kind: 'invalid' };
  }
  return { kind: 'ok', value: Number(parts[1]) * 10 + Number(parts[2] ?? '0') };
};

// «36,7» para la pantalla (coma decimal) a partir de las décimas.
export const formatTenths = (tenths: number, separator: ',' | '.' = ','): string =>
  `${Math.floor(tenths / 10).toString()}${separator}${(tenths % 10).toString()}`;
