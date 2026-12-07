/**
 * Basic data of the patient on P-02: date of birth and weight, with their validations (VAL-02,
 * VAL-03, VAL-04), the age on the day of the visit and the weight in tenths of a kilogram. The
 * definitions mirror the rules `VAL-02`, `VAL-03`, `VAL-04` and `R-NAV-01` of the rules engine;
 * the engine itself arrives with HU-03, which will add a parity test against these functions.
 *
 * Calendar arithmetic only: dates are year/month/day triples, never instants, so a change of
 * time zone cannot move a birthday (BR-HU02). Pure code, no dependencies.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

// ---- Rangos (de [V0] V-46: por confirmar con la Fundación) ----

export const BIRTH_YEAR_MIN = 1900;
export const AGE_MIN_YEARS = 10;
export const AGE_MAX_YEARS = 55;
// Peso en décimas de kg: 30,0 a 200,0 es lo esperado; más de 500,0 es un error de captura.
export const WEIGHT_MIN_TENTHS = 300;
export const WEIGHT_MAX_TENTHS = 2000;
export const WEIGHT_HARD_MAX_TENTHS = 5000;

// ---- Fechas de calendario ----

export type LocalDate = {
  readonly year: number;
  readonly month: number;
  readonly day: number;
};

const MS_PER_MINUTE = 60_000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

const pad = (value: number, length: number): string => value.toString().padStart(length, '0');

export const isRealDate = (year: number, month: number, day: number): boolean => {
  if (![year, month, day].every(Number.isInteger) || month < 1 || month > 12 || day < 1) {
    return false;
  }
  // `Date.UTC` corrige los días de más (30 de febrero → marzo): el viaje de ida y vuelta lo delata.
  const calendar = new Date(Date.UTC(year, month - 1, day));
  calendar.setUTCFullYear(year);
  return (
    calendar.getUTCFullYear() === year &&
    calendar.getUTCMonth() === month - 1 &&
    calendar.getUTCDate() === day
  );
};

export const toIsoDate = ({ year, month, day }: LocalDate): string =>
  `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;

// Lee `YYYY-MM-DD`; null si el texto no es una fecha real.
export const parseIsoDate = (text: string): LocalDate | null => {
  const parts = ISO_DATE.exec(text);
  if (!parts) {
    return null;
  }
  const date = { year: Number(parts[1]), month: Number(parts[2]), day: Number(parts[3]) };
  return isRealDate(date.year, date.month, date.day) ? date : null;
};

// Fecha local del teléfono en un instante: el instante más su desplazamiento respecto de UTC.
export const localDateOf = (epochMs: number, offsetMin: number): LocalDate => {
  const local = new Date(epochMs + offsetMin * MS_PER_MINUTE);
  if (Number.isNaN(local.getTime())) {
    throw new RangeError('The instant is not a valid date');
  }
  return { year: local.getUTCFullYear(), month: local.getUTCMonth() + 1, day: local.getUTCDate() };
};

// Negativo si `first` es anterior; cero si es la misma fecha.
export const compareDates = (first: LocalDate, second: LocalDate): number =>
  first.year - second.year || first.month - second.month || first.day - second.day;

// Años cumplidos a la fecha de referencia: exacta el día del cumpleaños y nunca decrece con la fecha.
export const ageInYears = (birth: LocalDate, reference: LocalDate): number => {
  const hadBirthday =
    reference.month > birth.month ||
    (reference.month === birth.month && reference.day >= birth.day);
  return reference.year - birth.year - (hadBirthday ? 0 : 1);
};

// ---- Lectura de lo que escribe el usuario ----

export type BirthDateInput = {
  readonly day: string;
  readonly month: string;
  readonly year: string;
};

export type BirthDateReading =
  | { readonly kind: 'empty' }
  | { readonly kind: 'invalid' }
  | { readonly kind: 'ok'; readonly date: LocalDate };

const DAY_OR_MONTH = /^\d{1,2}$/;
const YEAR = /^\d{4}$/;

export const readBirthDate = ({ day, month, year }: BirthDateInput): BirthDateReading => {
  const [d, m, y] = [day.trim(), month.trim(), year.trim()];
  if (d === '' && m === '' && y === '') {
    return { kind: 'empty' };
  }
  if (!DAY_OR_MONTH.test(d) || !DAY_OR_MONTH.test(m) || !YEAR.test(y)) {
    return { kind: 'invalid' };
  }
  const date = { year: Number(y), month: Number(m), day: Number(d) };
  if (date.year < BIRTH_YEAR_MIN || !isRealDate(date.year, date.month, date.day)) {
    return { kind: 'invalid' };
  }
  return { kind: 'ok', date };
};

// Partes de texto de una fecha ISO, para mostrarla en los tres campos.
export const birthDateInputOf = (isoDate: string | null): BirthDateInput => {
  const date = isoDate === null ? null : parseIsoDate(isoDate);
  return date === null
    ? { day: '', month: '', year: '' }
    : { day: pad(date.day, 2), month: pad(date.month, 2), year: pad(date.year, 4) };
};

export type WeightReading =
  | { readonly kind: 'empty' }
  | { readonly kind: 'invalid' }
  | { readonly kind: 'ok'; readonly tenths: number };

// Hasta tres dígitos enteros y, si hay separador, exactamente un decimal; coma o punto.
const WEIGHT = /^(\d{1,3})(?:[.,](\d))?$/;

export const readWeight = (text: string): WeightReading => {
  const value = text.trim();
  if (value === '') {
    return { kind: 'empty' };
  }
  const parts = WEIGHT.exec(value);
  if (!parts) {
    return { kind: 'invalid' };
  }
  const tenths = Number(parts[1]) * 10 + Number(parts[2] ?? '0');
  return tenths >= 1 && tenths <= WEIGHT_HARD_MAX_TENTHS
    ? { kind: 'ok', tenths }
    : { kind: 'invalid' };
};

// «65,5» para la pantalla (coma decimal) y «65.5» para la auditoría y el contrato (punto).
export const formatWeight = (tenths: number, separator: ',' | '.' = ','): string =>
  `${Math.floor(tenths / 10).toString()}${separator}${(tenths % 10).toString()}`;

// ---- Validación de P-02 (F1) ----

export type FieldError =
  | 'BIRTH_DATE_REQUIRED' // MSG-02
  | 'BIRTH_DATE_INVALID' // fecha imposible o anterior a 1900 (mensaje propuesto)
  | 'BIRTH_DATE_FUTURE' // MSG-03
  | 'WEIGHT_INVALID'; // formato (mensaje propuesto)

export type RangeWarning = {
  readonly field: 'BIRTH_DATE' | 'WEIGHT_KG';
  // Lo que se muestra: la edad en años o el peso con coma decimal.
  readonly value: string;
  readonly unit: 'años' | 'kg';
  readonly min: string;
  readonly max: string;
};

export type PatientDataInput = {
  readonly birthDate: BirthDateInput;
  readonly weight: string;
};

export type PatientDataContext = {
  // Fecha local del teléfono hoy.
  readonly today: LocalDate;
  // Fecha local de la visita (la de `openedAt` con su desplazamiento).
  readonly visitDate: LocalDate;
};

export type PatientDataValidation =
  | {
      readonly ok: false;
      readonly errors: { readonly birthDate?: FieldError; readonly weight?: FieldError };
    }
  | {
      readonly ok: true;
      readonly data: { readonly birthDate: string; readonly weightTenthsKg: number | null };
      readonly warnings: readonly RangeWarning[];
    };

export const validatePatientData = (
  input: PatientDataInput,
  { today, visitDate }: PatientDataContext,
): PatientDataValidation => {
  const birth = readBirthDate(input.birthDate);
  const weight = readWeight(input.weight);
  const errors: { birthDate?: FieldError; weight?: FieldError } = {};
  if (birth.kind === 'empty') {
    errors.birthDate = 'BIRTH_DATE_REQUIRED';
  } else if (birth.kind === 'invalid') {
    errors.birthDate = 'BIRTH_DATE_INVALID';
  } else if (compareDates(birth.date, today) > 0) {
    errors.birthDate = 'BIRTH_DATE_FUTURE';
  }
  if (weight.kind === 'invalid') {
    errors.weight = 'WEIGHT_INVALID';
  }
  if (birth.kind !== 'ok' || weight.kind === 'invalid' || errors.birthDate !== undefined) {
    return { ok: false, errors };
  }
  const warnings: RangeWarning[] = [];
  const age = ageInYears(birth.date, visitDate);
  if (age < AGE_MIN_YEARS || age > AGE_MAX_YEARS) {
    warnings.push({
      field: 'BIRTH_DATE',
      value: age.toString(),
      unit: 'años',
      min: AGE_MIN_YEARS.toString(),
      max: AGE_MAX_YEARS.toString(),
    });
  }
  const tenths = weight.kind === 'ok' ? weight.tenths : null;
  if (tenths !== null && (tenths < WEIGHT_MIN_TENTHS || tenths > WEIGHT_MAX_TENTHS)) {
    warnings.push({
      field: 'WEIGHT_KG',
      value: formatWeight(tenths),
      unit: 'kg',
      min: formatWeight(WEIGHT_MIN_TENTHS),
      max: formatWeight(WEIGHT_MAX_TENTHS),
    });
  }
  return {
    ok: true,
    data: { birthDate: toIsoDate(birth.date), weightTenthsKg: tenths },
    warnings,
  };
};
