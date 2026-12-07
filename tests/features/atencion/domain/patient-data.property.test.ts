/**
 * Property tests (PBT-01) for the basic data of the patient: P21 the age is exact at the birthday,
 * never decreases with the date and matches an independent count; P22 the weight reads back what it
 * writes, with a comma and with a point; P26 a future date is always rejected and today never is.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import {
  ageInYears,
  compareDates,
  formatWeight,
  isRealDate,
  readWeight,
  validatePatientData,
  WEIGHT_HARD_MAX_TENTHS,
  type LocalDate,
} from '../../../../src/features/atencion/domain';

const realDate: fc.Arbitrary<LocalDate> = fc
  .tuple(
    fc.integer({ min: 1900, max: 2100 }),
    fc.integer({ min: 1, max: 12 }),
    fc.integer({ min: 1, max: 31 }),
  )
  .filter(([year, month, day]) => isRealDate(year, month, day))
  .map(([year, month, day]) => ({ year, month, day }));

const encode = ({ year, month, day }: LocalDate): number => year * 10_000 + month * 100 + day;

const addDays = ({ year, month, day }: LocalDate, days: number): LocalDate => {
  const moved = new Date(Date.UTC(year, month - 1, day + days));
  return { year: moved.getUTCFullYear(), month: moved.getUTCMonth() + 1, day: moved.getUTCDate() };
};

// Cuenta independiente de la fórmula: años `n` más grandes tales que el cumpleaños número `n` ya pasó.
const countedAge = (birth: LocalDate, reference: LocalDate): number => {
  let years = 0;
  while (encode({ ...birth, year: birth.year + years + 1 }) <= encode(reference)) {
    years += 1;
  }
  return years;
};

describe('P21 · age in years', () => {
  it('matches an independent count for any birth date and any later date', async () => {
    await fc.assert(
      fc.property(realDate, fc.integer({ min: 0, max: 40_000 }), (birth, days) => {
        const reference = addDays(birth, days);
        expect(ageInYears(birth, reference)).toBe(countedAge(birth, reference));
      }),
    );
  });

  it('is exact on the birthday and one less the day before', async () => {
    await fc.assert(
      fc.property(realDate, fc.integer({ min: 1, max: 100 }), (birth, years) => {
        const birthday: LocalDate = { ...birth, year: birth.year + years };
        if (!isRealDate(birthday.year, birthday.month, birthday.day)) {
          return;
        }
        expect(ageInYears(birth, birthday)).toBe(years);
        expect(ageInYears(birth, addDays(birthday, -1))).toBe(years - 1);
      }),
    );
  });

  it('never decreases as the reference date moves forward, and grows by at most one a day', async () => {
    await fc.assert(
      fc.property(
        realDate,
        fc.integer({ min: 0, max: 40_000 }),
        fc.integer({ min: 0, max: 800 }),
        (birth, days, more) => {
          const first = addDays(birth, days);
          const second = addDays(first, more);
          const gap = ageInYears(birth, second) - ageInYears(birth, first);
          expect(gap).toBeGreaterThanOrEqual(0);
          expect(gap).toBeLessThanOrEqual(Math.ceil((more + 1) / 365));
        },
      ),
    );
  });

  it('is never negative from the day of birth on', async () => {
    await fc.assert(
      fc.property(realDate, fc.integer({ min: 0, max: 40_000 }), (birth, days) => {
        expect(ageInYears(birth, addDays(birth, days))).toBeGreaterThanOrEqual(0);
      }),
    );
  });
});

describe('P22 · weight text and tenths of kg', () => {
  const tenths = fc.integer({ min: 1, max: WEIGHT_HARD_MAX_TENTHS });

  it('reads back what it writes, with a comma and with a point', async () => {
    await fc.assert(
      fc.property(tenths, (value) => {
        expect(readWeight(formatWeight(value, ','))).toEqual({ kind: 'ok', tenths: value });
        expect(readWeight(formatWeight(value, '.'))).toEqual({ kind: 'ok', tenths: value });
      }),
    );
  });

  it('reads the same with a comma as with a point, and ignores the blanks around it', async () => {
    await fc.assert(
      fc.property(tenths, (value) => {
        const comma = readWeight(` ${formatWeight(value, ',')} `);
        expect(comma).toEqual(readWeight(formatWeight(value, '.')));
      }),
    );
  });

  it('normalizes any text that it accepts to a text that gives the same tenths', async () => {
    const piece = fc.constantFrom('0', '1', '5', '9', ',', '.', ' ', 'a');
    await fc.assert(
      fc.property(fc.array(piece, { maxLength: 7 }), (pieces) => {
        const reading = readWeight(pieces.join(''));
        if (reading.kind !== 'ok') {
          return;
        }
        expect(reading.tenths).toBeGreaterThanOrEqual(1);
        expect(reading.tenths).toBeLessThanOrEqual(WEIGHT_HARD_MAX_TENTHS);
        expect(readWeight(formatWeight(reading.tenths))).toEqual(reading);
      }),
    );
  });

  it('never accepts a value that has more than one decimal', async () => {
    await fc.assert(
      fc.property(tenths, fc.integer({ min: 0, max: 9 }), (value, extra) => {
        expect(readWeight(`${formatWeight(value, '.')}${extra.toString()}`).kind).toBe('invalid');
      }),
    );
  });
});

describe('P26 · date of birth against today', () => {
  const input = (date: LocalDate) => ({
    birthDate: {
      day: date.day.toString(),
      month: date.month.toString(),
      year: date.year.toString().padStart(4, '0'),
    },
    weight: '',
  });
  const todays = realDate.filter((date) => date.year >= 1920 && date.year <= 2090);

  it('rejects any date after today', async () => {
    await fc.assert(
      fc.property(todays, fc.integer({ min: 1, max: 4_000 }), (today, days) => {
        const future = addDays(today, days);
        expect(compareDates(future, today)).toBeGreaterThan(0);
        expect(validatePatientData(input(future), { today, visitDate: today })).toEqual({
          ok: false,
          errors: { birthDate: 'BIRTH_DATE_FUTURE' },
        });
      }),
    );
  });

  it('never reports a future date for today or any day before it (after 1900)', async () => {
    await fc.assert(
      fc.property(todays, fc.integer({ min: 0, max: 7_000 }), (today, days) => {
        const born = addDays(today, -days);
        const result = validatePatientData(input(born), { today, visitDate: today });
        expect(result.ok).toBe(true);
        expect(!result.ok && result.errors.birthDate).not.toBe('BIRTH_DATE_FUTURE');
      }),
    );
  });

  it('warns about the age exactly when it is below 10 or above 55', async () => {
    await fc.assert(
      fc.property(todays, fc.integer({ min: 0, max: 30_000 }), (today, days) => {
        const born = addDays(today, -days);
        if (born.year < 1900) {
          return;
        }
        const result = validatePatientData(input(born), { today, visitDate: today });
        const age = ageInYears(born, today);
        expect(result.ok && result.warnings.some((warning) => warning.field === 'BIRTH_DATE')).toBe(
          age < 10 || age > 55,
        );
      }),
    );
  });
});
