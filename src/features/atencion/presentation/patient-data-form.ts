/**
 * State of the form of P-02 as plain functions, with no React: what the user typed, the errors under
 * each field (MSG-02, MSG-03 and the proposed messages), the warnings that wait for confirmation
 * (MSG-04) and the values already confirmed. The hook only keeps this state and calls these
 * functions, so the rules can be tested without a screen.
 *
 * A confirmation belongs to the exact text that was confirmed: if the user changes the value, the
 * warning is asked again (VAL-04); if the text goes back to the confirmed one, it is not.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  ageInYears,
  birthDateInputOf,
  formatWeight,
  readBirthDate,
  validatePatientData,
  compareDates,
  type FieldError,
  type LocalDate,
  type PatientData,
  type PatientDataContext,
  type RangeWarning,
} from '../domain';

export type FormFields = {
  readonly day: string;
  readonly month: string;
  readonly year: string;
  readonly weight: string;
};

export type FieldName = keyof FormFields;

export type FormErrors = {
  readonly birthDate?: FieldError;
  readonly weight?: FieldError;
};

// Textos confirmados con su valor exacto: la fecha como `d/m/a` y el peso como se escribió.
export type ConfirmedValues = {
  readonly BIRTH_DATE?: string;
  readonly WEIGHT_KG?: string;
};

export type FormState = {
  readonly fields: FormFields;
  readonly errors: FormErrors;
  // Sube cada vez que aparecen errores, para llevar el foco al primer campo con error.
  readonly errorCount: number;
  readonly focusField: 'birthDate' | 'weight' | null;
  // Advertencias de rango que esperan «Confirmar» o «Corregir».
  readonly pending: readonly RangeWarning[];
  readonly confirmed: ConfirmedValues;
};

export type SaveData = { readonly birthDate: string; readonly weightTenthsKg: number | null };

export type SubmitDecision =
  | { readonly kind: 'errors'; readonly state: FormState }
  | { readonly kind: 'confirm'; readonly state: FormState }
  | { readonly kind: 'save'; readonly state: FormState; readonly data: SaveData };

const MAX_DAY_OR_MONTH_LENGTH = 2;
const MAX_YEAR_LENGTH = 4;
const MAX_WEIGHT_LENGTH = 5;

const MAX_LENGTHS: Readonly<Record<FieldName, number>> = {
  day: MAX_DAY_OR_MONTH_LENGTH,
  month: MAX_DAY_OR_MONTH_LENGTH,
  year: MAX_YEAR_LENGTH,
  weight: MAX_WEIGHT_LENGTH,
};

export const FIELD_MAX_LENGTHS = MAX_LENGTHS;

const birthKey = ({ day, month, year }: FormFields): string =>
  `${day.trim()}/${month.trim()}/${year.trim()}`;

export const initialForm = (data: PatientData): FormState => {
  const fields: FormFields = {
    ...birthDateInputOf(data.birthDate),
    weight: data.weightTenthsKg === null ? '' : formatWeight(data.weightTenthsKg),
  };
  return {
    fields,
    errors: {},
    errorCount: 0,
    focusField: null,
    pending: [],
    // Lo que ya está guardado se guardó después de confirmarlo: no se vuelve a pedir mientras no cambie.
    confirmed: {
      ...(data.birthDate === null ? {} : { BIRTH_DATE: birthKey(fields) }),
      ...(data.weightTenthsKg === null ? {} : { WEIGHT_KG: fields.weight.trim() }),
    },
  };
};

// Solo dígitos en la fecha; dígitos y un separador decimal en el peso. Lo demás no entra al campo.
const sanitize = (name: FieldName, value: string): string => {
  const cleaned = name === 'weight' ? value.replace(/[^0-9.,]/g, '') : value.replace(/\D/g, '');
  return cleaned.slice(0, MAX_LENGTHS[name]);
};

export const editField = (state: FormState, name: FieldName, value: string): FormState => {
  const next = sanitize(name, value);
  if (next === state.fields[name]) {
    return state;
  }
  const isWeight = name === 'weight';
  // Cambiar un campo limpia el error de ese campo y cierra la confirmación pendiente: hay que revisar de nuevo.
  const otherError = isWeight ? state.errors.birthDate : state.errors.weight;
  const errors: FormErrors =
    otherError === undefined ? {} : isWeight ? { birthDate: otherError } : { weight: otherError };
  return {
    ...state,
    fields: { ...state.fields, [name]: next },
    errors,
    pending: [],
  };
};

const keyOf = (state: FormState, field: RangeWarning['field']): string =>
  field === 'BIRTH_DATE' ? birthKey(state.fields) : state.fields.weight.trim();

const isConfirmed = (state: FormState, warning: RangeWarning): boolean =>
  state.confirmed[warning.field] === keyOf(state, warning.field);

export const decideSubmit = (state: FormState, context: PatientDataContext): SubmitDecision => {
  const result = validatePatientData(
    {
      birthDate: { day: state.fields.day, month: state.fields.month, year: state.fields.year },
      weight: state.fields.weight,
    },
    context,
  );
  if (!result.ok) {
    return {
      kind: 'errors',
      state: {
        ...state,
        errors: result.errors,
        errorCount: state.errorCount + 1,
        focusField: result.errors.birthDate === undefined ? 'weight' : 'birthDate',
        pending: [],
      },
    };
  }
  const pending = result.warnings.filter((warning) => !isConfirmed(state, warning));
  if (pending.length > 0) {
    return { kind: 'confirm', state: { ...state, errors: {}, focusField: null, pending } };
  }
  return { kind: 'save', state: { ...state, errors: {}, pending: [] }, data: result.data };
};

// «Confirmar»: lo que esperaba confirmación queda confirmado con el texto exacto que se ve.
export const confirmPending = (state: FormState): FormState => ({
  ...state,
  pending: [],
  confirmed: state.pending.reduce<ConfirmedValues>(
    (confirmed, warning) => ({ ...confirmed, [warning.field]: keyOf(state, warning.field) }),
    state.confirmed,
  ),
});

// «Corregir»: se cierra la advertencia y el usuario edita el valor.
export const dismissPending = (state: FormState): FormState => ({
  ...state,
  pending: [],
  focusField: state.pending[0]?.field === 'WEIGHT_KG' ? 'weight' : 'birthDate',
  errorCount: state.errorCount + 1,
});

// Edad que se muestra mientras se escribe: solo con una fecha completa, real y que no sea futura.
export const liveAge = (
  state: FormState,
  { today, visitDate }: { readonly today: LocalDate; readonly visitDate: LocalDate },
): number | null => {
  const reading = readBirthDate({
    day: state.fields.day,
    month: state.fields.month,
    year: state.fields.year,
  });
  if (reading.kind !== 'ok' || compareDates(reading.date, today) > 0) {
    return null;
  }
  const age = ageInYears(reading.date, visitDate);
  return age < 0 ? null : age;
};
