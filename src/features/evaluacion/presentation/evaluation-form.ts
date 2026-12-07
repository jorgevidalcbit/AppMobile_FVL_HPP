/**
 * Pure state of the form of P-03 (HU-03): the text of each numeric field as the person typed it, the
 * options chosen and the hemoglobin boxes. `draftOfForm` reads the texts into an `EvaluationDraft`;
 * a text that cannot be read as a number is reported (it blocks the review with its own message)
 * and never reaches the engine as a value. The form lives in the store of the draft, so P-04 can
 * give it back to P-03 untouched («Corregir datos», D3-18).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  EMPTY_DRAFT,
  hemoglobinViewOf,
  readTenths,
  readWholeNumber,
  toggleHemoglobinState,
  type BleedingMethod,
  type BleedingTime,
  type CapillaryRefill,
  type Consciousness,
  type EvaluationDraft,
  type EvaluationField,
  type HemoglobinInput,
  type HemoglobinState,
  type HemoglobinView,
  type NumberReading,
  type SkinColor,
} from '../../atencion';
import type { NumericField } from './evaluation-texts';

export const TEXT_FIELDS = [
  'bleedingMl',
  'systolic',
  'diastolic',
  'heartRate',
  'temperature',
  'hemoglobin',
] as const;
export type TextFieldName = (typeof TEXT_FIELDS)[number];

// Cómo se lee el texto de cada campo y a qué campo de la evaluación corresponde.
export const TEXT_FIELD_KIND: Readonly<Record<TextFieldName, 'whole' | 'tenths'>> = {
  bleedingMl: 'whole',
  systolic: 'whole',
  diastolic: 'whole',
  heartRate: 'whole',
  temperature: 'tenths',
  hemoglobin: 'tenths',
};

export const FIELD_OF_TEXT: Readonly<Record<TextFieldName, NumericField>> = {
  bleedingMl: 'bleedingMl',
  systolic: 'systolic',
  diastolic: 'diastolic',
  heartRate: 'heartRate',
  temperature: 'temperatureTenthsC',
  hemoglobin: 'hemoglobinTenthsGdl',
};

export const TEXT_MAX_LENGTH = 6;

export type ChoiceName =
  | 'method'
  | 'bleedingTime'
  | 'abnormalUterineTone'
  | 'consciousness'
  | 'skinColor'
  | 'capillaryRefill'
  | 'collapseOrCoagulopathy';

export type EvaluationForm = {
  readonly texts: Readonly<Record<TextFieldName, string>>;
  readonly method: BleedingMethod | null;
  readonly bleedingTime: BleedingTime | null;
  readonly abnormalUterineTone: boolean | null;
  readonly consciousness: Consciousness | null;
  readonly skinColor: SkinColor | null;
  readonly capillaryRefill: CapillaryRefill | null;
  // Lo que la persona marcó a mano en las casillas de hemoglobina (D3-14).
  readonly hemoglobinState: HemoglobinState | null;
  readonly collapseOrCoagulopathy: boolean | null;
};

export const EMPTY_FORM: EvaluationForm = {
  texts: {
    bleedingMl: '',
    systolic: '',
    diastolic: '',
    heartRate: '',
    temperature: '',
    hemoglobin: '',
  },
  method: null,
  bleedingTime: null,
  abnormalUterineTone: null,
  consciousness: null,
  skinColor: null,
  capillaryRefill: null,
  hemoglobinState: null,
  collapseOrCoagulopathy: null,
};

// Solo dígitos en los enteros; dígitos y un separador decimal en los de un decimal.
const cleaned = (name: TextFieldName, value: string): string => {
  const allowed = TEXT_FIELD_KIND[name] === 'whole' ? /\D/g : /[^\d.,]/g;
  return value.replace(allowed, '').slice(0, TEXT_MAX_LENGTH);
};

export const setText = (
  form: EvaluationForm,
  name: TextFieldName,
  value: string,
): EvaluationForm => ({
  ...form,
  texts: { ...form.texts, [name]: cleaned(name, value) },
});

// Las opciones obligatorias (tiempo de sangrado) se cambian; las demás se desmarcan al tocarlas de nuevo.
const REQUIRED_CHOICES: readonly ChoiceName[] = ['bleedingTime'];

export const selectChoice = <Name extends ChoiceName>(
  form: EvaluationForm,
  name: Name,
  value: EvaluationForm[Name],
): EvaluationForm => ({
  ...form,
  [name]: form[name] === value && !REQUIRED_CHOICES.includes(name) ? null : value,
});

const readText = (name: TextFieldName, text: string): NumberReading =>
  TEXT_FIELD_KIND[name] === 'whole' ? readWholeNumber(text) : readTenths(text);

const valueOf = (reading: NumberReading): number | null =>
  reading.kind === 'ok' ? reading.value : null;

// La hemoglobina como la entiende el dominio: lo marcado y el valor exacto si se pudo leer.
export const hemoglobinInputOf = (form: EvaluationForm): HemoglobinInput => ({
  manualState: form.hemoglobinState,
  tenthsGdl: valueOf(readText('hemoglobin', form.texts.hemoglobin)),
});

export const hemoglobinViewOfForm = (form: EvaluationForm): HemoglobinView =>
  hemoglobinViewOf(hemoglobinInputOf(form));

export const toggleHemoglobin = (form: EvaluationForm, state: HemoglobinState): EvaluationForm => ({
  ...form,
  hemoglobinState: toggleHemoglobinState(hemoglobinInputOf(form), state).manualState,
});

export type FormReading = {
  readonly draft: EvaluationDraft;
  // Campos de texto con algo escrito que no es un número válido, en el orden de la pantalla.
  readonly unreadable: readonly TextFieldName[];
};

export const draftOfForm = (form: EvaluationForm): FormReading => {
  const readings = {
    bleedingMl: readText('bleedingMl', form.texts.bleedingMl),
    systolic: readText('systolic', form.texts.systolic),
    diastolic: readText('diastolic', form.texts.diastolic),
    heartRate: readText('heartRate', form.texts.heartRate),
    temperature: readText('temperature', form.texts.temperature),
    hemoglobin: readText('hemoglobin', form.texts.hemoglobin),
  };
  return {
    draft: {
      ...EMPTY_DRAFT,
      bleedingMl: valueOf(readings.bleedingMl),
      method: form.method,
      bleedingTime: form.bleedingTime,
      abnormalUterineTone: form.abnormalUterineTone,
      systolic: valueOf(readings.systolic),
      diastolic: valueOf(readings.diastolic),
      heartRate: valueOf(readings.heartRate),
      temperatureTenthsC: valueOf(readings.temperature),
      consciousness: form.consciousness,
      skinColor: form.skinColor,
      capillaryRefill: form.capillaryRefill,
      hemoglobinState: form.hemoglobinState,
      hemoglobinTenthsGdl: valueOf(readings.hemoglobin),
      collapseOrCoagulopathy: form.collapseOrCoagulopathy,
    },
    unreadable: TEXT_FIELDS.filter((name) => readings[name].kind === 'invalid'),
  };
};

// Orden de los campos en la pantalla: a él se ajusta el foco hacia el primer error.
export const SCREEN_ORDER: readonly EvaluationField[] = [
  'bleedingMl',
  'method',
  'bleedingTime',
  'systolic',
  'diastolic',
  'heartRate',
  'temperatureTenthsC',
  'abnormalUterineTone',
  'consciousness',
  'skinColor',
  'capillaryRefill',
  'hemoglobinState',
  'hemoglobinTenthsGdl',
  'collapseOrCoagulopathy',
];

export const firstOnScreen = (fields: readonly EvaluationField[]): EvaluationField | null =>
  SCREEN_ORDER.find((field) => fields.includes(field)) ?? null;
