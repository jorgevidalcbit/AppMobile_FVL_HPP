/**
 * Tests for the basic data of the patient on P-02: calendar dates, the age on the day of the visit,
 * the reading of the three date fields and of the weight, and the validations VAL-02, VAL-03 and
 * VAL-04 with their limits (CA-02.1 to CA-02.6).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  ageInYears,
  birthDateInputOf,
  compareDates,
  formatWeight,
  isRealDate,
  localDateOf,
  parseIsoDate,
  readBirthDate,
  readWeight,
  toIsoDate,
  validatePatientData,
  type LocalDate,
  type PatientDataInput,
} from '../../../../src/features/atencion/domain';

const TODAY: LocalDate = { year: 2026, month: 12, day: 4 };

const date = (day: string, month: string, year: string) => ({ day, month, year });

// Fecha de nacimiento que a `TODAY` da exactamente `years` años cumplidos (el cumpleaños fue hoy).
const bornYearsAgo = (years: number, today: LocalDate = TODAY) =>
  date(today.day.toString(), today.month.toString(), (today.year - years).toString());

const validate = (
  input: Partial<PatientDataInput> & Pick<PatientDataInput, 'birthDate'>,
  today: LocalDate = TODAY,
  visitDate: LocalDate = today,
) => validatePatientData({ weight: '', ...input }, { today, visitDate });

describe('calendar dates', () => {
  it('knows the real dates, the leap years and the month lengths', () => {
    expect(isRealDate(2024, 2, 29)).toBe(true);
    expect(isRealDate(2000, 2, 29)).toBe(true);
    expect(isRealDate(2023, 2, 29)).toBe(false);
    expect(isRealDate(1900, 2, 29)).toBe(false);
    expect(isRealDate(2026, 4, 31)).toBe(false);
    expect(isRealDate(2026, 12, 31)).toBe(true);
    expect(isRealDate(2026, 0, 10)).toBe(false);
    expect(isRealDate(2026, 13, 10)).toBe(false);
    expect(isRealDate(2026, 5, 0)).toBe(false);
    expect(isRealDate(2026.5, 5, 10)).toBe(false);
  });

  it('does not map years 0 to 99 to the 1900s', () => {
    expect(isRealDate(99, 1, 1)).toBe(true);
    expect(toIsoDate({ year: 99, month: 1, day: 1 })).toBe('0099-01-01');
  });

  it('writes and reads the ISO date', () => {
    expect(toIsoDate({ year: 1994, month: 3, day: 7 })).toBe('1994-03-07');
    expect(parseIsoDate('1994-03-07')).toEqual({ year: 1994, month: 3, day: 7 });
    expect(parseIsoDate('1994-02-30')).toBeNull();
    expect(parseIsoDate('1994-3-7')).toBeNull();
    expect(parseIsoDate('07/03/1994')).toBeNull();
    expect(parseIsoDate('')).toBeNull();
  });

  it('takes the local date from the instant and the offset of the phone', () => {
    // 2026-12-04 03:15 UTC es 2026-12-03 22:15 en Colombia (UTC-5).
    expect(localDateOf(Date.UTC(2026, 11, 4, 3, 15), -300)).toEqual({
      year: 2026,
      month: 12,
      day: 3,
    });
    expect(localDateOf(Date.UTC(2026, 11, 31, 22, 30), 330)).toEqual({
      year: 2027,
      month: 1,
      day: 1,
    });
    expect(localDateOf(Date.UTC(2026, 11, 4, 3, 15), 0)).toEqual({ year: 2026, month: 12, day: 4 });
  });

  it('rejects an instant that is not a date', () => {
    expect(() => localDateOf(Number.NaN, 0)).toThrow(RangeError);
  });

  it('compares dates as calendar triples', () => {
    expect(compareDates(TODAY, TODAY)).toBe(0);
    expect(compareDates({ year: 2026, month: 12, day: 3 }, TODAY)).toBeLessThan(0);
    expect(compareDates({ year: 2027, month: 1, day: 1 }, TODAY)).toBeGreaterThan(0);
    expect(compareDates({ year: 2026, month: 11, day: 30 }, TODAY)).toBeLessThan(0);
  });
});

describe('ageInYears', () => {
  const birth: LocalDate = { year: 1994, month: 3, day: 7 };

  it('is exact on the birthday and the day before', () => {
    expect(ageInYears(birth, { year: 2026, month: 3, day: 7 })).toBe(32);
    expect(ageInYears(birth, { year: 2026, month: 3, day: 6 })).toBe(31);
    expect(ageInYears(birth, { year: 2026, month: 3, day: 8 })).toBe(32);
    expect(ageInYears(birth, { year: 2026, month: 2, day: 28 })).toBe(31);
    expect(ageInYears(birth, { year: 2026, month: 12, day: 31 })).toBe(32);
  });

  it('is zero in the first year and in the day of birth', () => {
    expect(ageInYears(birth, birth)).toBe(0);
    expect(ageInYears(birth, { year: 1995, month: 3, day: 6 })).toBe(0);
  });

  it('counts the birthday of 29 February from 1 March in a year that is not leap', () => {
    const leap: LocalDate = { year: 2000, month: 2, day: 29 };
    expect(ageInYears(leap, { year: 2025, month: 2, day: 28 })).toBe(24);
    expect(ageInYears(leap, { year: 2025, month: 3, day: 1 })).toBe(25);
    expect(ageInYears(leap, { year: 2028, month: 2, day: 29 })).toBe(28);
  });
});

describe('readBirthDate', () => {
  it('says empty when the three fields are empty or blank', () => {
    expect(readBirthDate(date('', '', ''))).toEqual({ kind: 'empty' });
    expect(readBirthDate(date(' ', '  ', ''))).toEqual({ kind: 'empty' });
  });

  it('reads a day, a month and a year of four digits', () => {
    expect(readBirthDate(date('7', '3', '1994'))).toEqual({
      kind: 'ok',
      date: { year: 1994, month: 3, day: 7 },
    });
    expect(readBirthDate(date('07', '03', '1994'))).toEqual({
      kind: 'ok',
      date: { year: 1994, month: 3, day: 7 },
    });
    expect(readBirthDate(date(' 7 ', ' 3 ', ' 1994 '))).toMatchObject({ kind: 'ok' });
  });

  it('is invalid when a field is missing, is not a number or has the wrong length', () => {
    for (const input of [
      date('7', '', ''),
      date('', '3', '1994'),
      date('7', '3', ''),
      date('7', '3', '94'),
      date('7', '3', '19944'),
      date('007', '3', '1994'),
      date('a', '3', '1994'),
      date('7', '3', '19a4'),
      date('7.5', '3', '1994'),
      date('-7', '3', '1994'),
      date('1e1', '3', '1994'),
    ]) {
      expect([input, readBirthDate(input).kind]).toEqual([input, 'invalid']);
    }
  });

  it('is invalid for a day that does not exist and for a year before 1900', () => {
    expect(readBirthDate(date('30', '2', '1994')).kind).toBe('invalid');
    expect(readBirthDate(date('31', '4', '1994')).kind).toBe('invalid');
    expect(readBirthDate(date('0', '3', '1994')).kind).toBe('invalid');
    expect(readBirthDate(date('7', '13', '1994')).kind).toBe('invalid');
    expect(readBirthDate(date('29', '2', '2023')).kind).toBe('invalid');
    expect(readBirthDate(date('31', '12', '1899')).kind).toBe('invalid');
    expect(readBirthDate(date('1', '1', '1900')).kind).toBe('ok');
    expect(readBirthDate(date('29', '2', '2024')).kind).toBe('ok');
  });

  it('shows a saved date in the three fields and an empty one as blank', () => {
    expect(birthDateInputOf('1994-03-07')).toEqual(date('07', '03', '1994'));
    expect(birthDateInputOf(null)).toEqual(date('', '', ''));
    expect(birthDateInputOf('no es fecha')).toEqual(date('', '', ''));
  });
});

describe('readWeight', () => {
  it('reads kilograms with a comma or a point and at most one decimal', () => {
    expect(readWeight('65')).toEqual({ kind: 'ok', tenths: 650 });
    expect(readWeight('65,5')).toEqual({ kind: 'ok', tenths: 655 });
    expect(readWeight('65.5')).toEqual({ kind: 'ok', tenths: 655 });
    expect(readWeight(' 65,0 ')).toEqual({ kind: 'ok', tenths: 650 });
    expect(readWeight('0,1')).toEqual({ kind: 'ok', tenths: 1 });
    expect(readWeight('500,0')).toEqual({ kind: 'ok', tenths: 5000 });
  });

  it('is empty for blank text', () => {
    expect(readWeight('')).toEqual({ kind: 'empty' });
    expect(readWeight('   ')).toEqual({ kind: 'empty' });
  });

  it('rejects more decimals, text, zero, negatives, separators alone and more than 500,0', () => {
    for (const text of [
      '65,55',
      'abc',
      '0',
      '0,0',
      '-5',
      '500,1',
      '501',
      '1000',
      '65.',
      ',5',
      '.5',
      '6,5,5',
      '65 kg',
      '1e2',
      '٦٥',
    ]) {
      expect([text, readWeight(text).kind]).toEqual([text, 'invalid']);
    }
  });

  it('formats with a comma for the screen and with a point for the audit', () => {
    expect(formatWeight(655)).toBe('65,5');
    expect(formatWeight(655, '.')).toBe('65.5');
    expect(formatWeight(650, '.')).toBe('65.0');
    expect(formatWeight(300)).toBe('30,0');
    expect(formatWeight(5, '.')).toBe('0.5');
  });
});

describe('validatePatientData · date of birth (CA-02.1, CA-02.2)', () => {
  it('asks for the date when it is missing (MSG-02) even if the weight is there', () => {
    expect(validate({ birthDate: date('', '', ''), weight: '65' })).toEqual({
      ok: false,
      errors: { birthDate: 'BIRTH_DATE_REQUIRED' },
    });
  });

  it('rejects a future date (MSG-03) and accepts today', () => {
    expect(validate({ birthDate: date('5', '12', '2026') })).toEqual({
      ok: false,
      errors: { birthDate: 'BIRTH_DATE_FUTURE' },
    });
    expect(validate({ birthDate: date('4', '1', '2027') }).ok).toBe(false);
    expect(validate({ birthDate: date('4', '12', '2026') })).toMatchObject({ ok: true });
  });

  it('rejects a date that does not exist or is before 1900 with the proposed message', () => {
    expect(validate({ birthDate: date('30', '2', '1994') })).toEqual({
      ok: false,
      errors: { birthDate: 'BIRTH_DATE_INVALID' },
    });
    expect(validate({ birthDate: date('1', '1', '1899') })).toEqual({
      ok: false,
      errors: { birthDate: 'BIRTH_DATE_INVALID' },
    });
  });

  it('returns the date as ISO text', () => {
    expect(validate({ birthDate: date('7', '3', '1994'), weight: '65,5' })).toEqual({
      ok: true,
      data: { birthDate: '1994-03-07', weightTenthsKg: 655 },
      warnings: [],
    });
  });
});

describe('validatePatientData · age range (CA-02.3, VAL-04)', () => {
  it('does not warn at 10 and 55 years', () => {
    expect(validate({ birthDate: bornYearsAgo(10) })).toMatchObject({ ok: true, warnings: [] });
    expect(validate({ birthDate: bornYearsAgo(55) })).toMatchObject({ ok: true, warnings: [] });
    expect(validate({ birthDate: bornYearsAgo(30) })).toMatchObject({ ok: true, warnings: [] });
  });

  it('asks for confirmation below 10 and above 55 with the age, unit and limits', () => {
    expect(validate({ birthDate: bornYearsAgo(9) })).toMatchObject({
      ok: true,
      warnings: [{ field: 'BIRTH_DATE', value: '9', unit: 'años', min: '10', max: '55' }],
    });
    expect(validate({ birthDate: bornYearsAgo(56) })).toMatchObject({
      ok: true,
      warnings: [{ field: 'BIRTH_DATE', value: '56', unit: 'años' }],
    });
  });

  it('turns 10 the day of the birthday: the day before it still warns with 9', () => {
    const tomorrowTenYearsAgo = date('5', '12', (TODAY.year - 10).toString());
    expect(validate({ birthDate: tomorrowTenYearsAgo })).toMatchObject({
      warnings: [{ field: 'BIRTH_DATE', value: '9' }],
    });
    const yesterdayTenYearsAgo = date('3', '12', (TODAY.year - 10).toString());
    expect(validate({ birthDate: yesterdayTenYearsAgo })).toMatchObject({ ok: true, warnings: [] });
  });

  it('counts the age on the day of the visit, not on the day of the capture', () => {
    // Nació el 4/12/1971: el 3/12/2026 tenía 54 y el 4/12/2026 cumple 55. Se captura 6 meses después.
    const visit: LocalDate = { year: 2026, month: 12, day: 3 };
    const later: LocalDate = { year: 2027, month: 6, day: 1 };
    const result = validate({ birthDate: date('4', '12', '1971') }, later, visit);
    expect(result).toMatchObject({ ok: true, warnings: [] });
    // Nació el 3/12/1970: el día de la visita cumplió 56, edad fuera de rango.
    expect(validate({ birthDate: date('3', '12', '1970') }, later, visit)).toMatchObject({
      warnings: [{ field: 'BIRTH_DATE', value: '56' }],
    });
  });
});

describe('validatePatientData · weight (CA-02.4, CA-02.5)', () => {
  const adult = date('7', '3', '1994');

  it('lets the weight be empty', () => {
    expect(validate({ birthDate: adult, weight: '' })).toEqual({
      ok: true,
      data: { birthDate: '1994-03-07', weightTenthsKg: null },
      warnings: [],
    });
  });

  it('accepts 30,0 and 200,0 without warning', () => {
    expect(validate({ birthDate: adult, weight: '30,0' })).toMatchObject({
      ok: true,
      warnings: [],
    });
    expect(validate({ birthDate: adult, weight: '200' })).toMatchObject({ ok: true, warnings: [] });
    expect(validate({ birthDate: adult, weight: '65.5' })).toMatchObject({
      ok: true,
      warnings: [],
    });
  });

  it('asks for confirmation at 29,9 and at 200,1, with the value and the limits', () => {
    expect(validate({ birthDate: adult, weight: '29,9' })).toMatchObject({
      ok: true,
      warnings: [{ field: 'WEIGHT_KG', value: '29,9', unit: 'kg', min: '30,0', max: '200,0' }],
    });
    expect(validate({ birthDate: adult, weight: '200.1' })).toMatchObject({
      warnings: [{ field: 'WEIGHT_KG', value: '200,1', unit: 'kg' }],
    });
  });

  it('accepts up to 500,0 kg with the warning, and rejects more or a wrong format', () => {
    expect(validate({ birthDate: adult, weight: '500' })).toMatchObject({
      ok: true,
      warnings: [{ field: 'WEIGHT_KG', value: '500,0' }],
    });
    for (const weight of ['500,1', '65,55', 'abc', '0', '-3']) {
      expect(validate({ birthDate: adult, weight })).toEqual({
        ok: false,
        errors: { weight: 'WEIGHT_INVALID' },
      });
    }
  });

  it('gives both warnings, age first, when both are out of range', () => {
    const result = validate({ birthDate: bornYearsAgo(9), weight: '20' });
    expect(result).toMatchObject({ ok: true });
    expect(result.ok && result.warnings.map((warning) => warning.field)).toEqual([
      'BIRTH_DATE',
      'WEIGHT_KG',
    ]);
  });

  it('reports the errors of both fields together and gives no warning while there is an error', () => {
    expect(validate({ birthDate: date('', '', ''), weight: 'abc' })).toEqual({
      ok: false,
      errors: { birthDate: 'BIRTH_DATE_REQUIRED', weight: 'WEIGHT_INVALID' },
    });
    expect(validate({ birthDate: bornYearsAgo(9), weight: 'abc' })).toEqual({
      ok: false,
      errors: { weight: 'WEIGHT_INVALID' },
    });
  });
});
