/**
 * Texts of P-02 «Datos de la paciente» and of the patient block of the summary, in Spanish. MSG-02,
 * MSG-03 and MSG-04 come from the design; the messages marked as proposed are pending confirmation
 * by the Fundación. No text here names the patient: the app keeps no identity (BR-DB-05).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { formatWeight, parseIsoDate, type FieldError, type RangeWarning } from '../domain';

// MSG-02 (CA-02.1): se muestra tal cual y el campo queda resaltado.
export const BIRTH_DATE_REQUIRED_MESSAGE = 'Complete los campos obligatorios: Fecha de nacimiento.';
// MSG-03 (CA-02.2).
export const BIRTH_DATE_FUTURE_MESSAGE = 'La fecha de nacimiento no puede ser posterior a hoy.';
// Propuestos: la Fundación los confirma.
export const BIRTH_DATE_INVALID_MESSAGE = 'La fecha de nacimiento no es una fecha válida.';
export const WEIGHT_INVALID_MESSAGE = 'Escriba el peso en kg con un decimal como máximo.';

const FIELD_ERROR_MESSAGES: Readonly<Record<FieldError, string>> = {
  BIRTH_DATE_REQUIRED: BIRTH_DATE_REQUIRED_MESSAGE,
  BIRTH_DATE_FUTURE: BIRTH_DATE_FUTURE_MESSAGE,
  BIRTH_DATE_INVALID: BIRTH_DATE_INVALID_MESSAGE,
  WEIGHT_INVALID: WEIGHT_INVALID_MESSAGE,
};

export const fieldErrorMessage = (error: FieldError): string => FIELD_ERROR_MESSAGES[error];

// MSG-04 (CA-02.3, CA-02.5): «El valor {valor} {unidad} está fuera del rango esperado ({mín}-{máx}). ¿Confirma que es correcto?»
export const rangeWarningMessage = ({ value, unit, min, max }: RangeWarning): string =>
  `El valor ${value} ${unit} está fuera del rango esperado (${min}-${max}). ¿Confirma que es correcto?`;

export const PATIENT_TEXTS = {
  title: 'Datos de la paciente',
  birthDate: 'Fecha de nacimiento',
  birthDateRequired: 'obligatoria',
  day: 'Día',
  dayLabel: 'Día de nacimiento',
  dayPlaceholder: 'dd',
  month: 'Mes',
  monthLabel: 'Mes de nacimiento',
  monthPlaceholder: 'mm',
  year: 'Año',
  yearLabel: 'Año de nacimiento',
  yearPlaceholder: 'aaaa',
  weight: 'Peso (kg)',
  weightLabel: 'Peso en kilogramos',
  weightHint: 'Opcional. Un decimal como máximo.',
  ageLabel: (years: number): string => `Edad: ${years.toString()} ${years === 1 ? 'año' : 'años'}`,
  agePending: 'Escriba la fecha completa para ver la edad.',
  confirm: 'Confirmar',
  correct: 'Corregir',
  next: 'Continuar',
  save: 'Guardar',
  saving: 'Guardando…',
  back: 'Volver',
  notFound: 'No se encontró esta atención en este equipo.',
  closed: 'La atención está cerrada: los datos de la paciente son de solo lectura.',
  closedByOtherWrite: 'Esta atención ya no admite cambios.',
  loading: 'Cargando los datos…',
  // Resumen provisional (tarjeta de datos y acción de edición).
  summaryTitle: 'Datos de la paciente',
  summaryBirthDate: 'Fecha de nacimiento',
  summaryAge: 'Edad',
  summaryWeight: 'Peso',
  summaryWeightMissing: 'No registrado',
  summaryEdit: 'Datos de la paciente',
  summaryEditHint: 'Abre la pantalla para corregir la fecha de nacimiento o el peso',
} as const;

// `1994-03-07` → `07/03/1994`; un texto que no es fecha se muestra vacío.
export const birthDateText = (isoDate: string | null): string => {
  const date = isoDate === null ? null : parseIsoDate(isoDate);
  return date === null
    ? ''
    : `${date.day.toString().padStart(2, '0')}/${date.month.toString().padStart(2, '0')}/${date.year.toString().padStart(4, '0')}`;
};

export const weightText = (tenths: number | null): string =>
  tenths === null ? PATIENT_TEXTS.summaryWeightMissing : `${formatWeight(tenths)} kg`;
