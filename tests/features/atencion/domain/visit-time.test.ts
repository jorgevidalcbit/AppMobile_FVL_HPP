/**
 * Tests for the date and time of the visit shown on P-01 (`dd/mm/aaaa hh:mm`, local time).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import { formatVisitClock, formatVisitDateTime } from '../../../../src/features/atencion/domain';

const COLOMBIA = -300;

describe('formatVisitDateTime', () => {
  it('shows the local time of the phone, not UTC', () => {
    // 2026-12-04 03:15 UTC es 2026-12-03 22:15 en Colombia (UTC-5).
    expect(formatVisitDateTime(Date.UTC(2026, 11, 4, 3, 15), COLOMBIA)).toBe('03/12/2026 22:15');
  });

  it('is the same as UTC with a zero offset', () => {
    expect(formatVisitDateTime(Date.UTC(2026, 0, 5, 9, 7), 0)).toBe('05/01/2026 09:07');
  });

  it('handles an offset to the east of UTC and a change of day', () => {
    expect(formatVisitDateTime(Date.UTC(2026, 11, 31, 22, 30), 330)).toBe('01/01/2027 04:00');
  });

  it('pads day, month, hour and minute with zero', () => {
    expect(formatVisitDateTime(Date.UTC(2026, 2, 1, 0, 0), 0)).toBe('01/03/2026 00:00');
  });

  it('refuses an instant that is not a date', () => {
    expect(() => formatVisitDateTime(Number.NaN, 0)).toThrow(RangeError);
    expect(() => formatVisitDateTime(Number.POSITIVE_INFINITY, 0)).toThrow(RangeError);
  });

  it('always has the shape dd/mm/aaaa hh:mm (property)', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 946_684_800_000, max: 4_102_444_800_000 }),
        fc.integer({ min: -720, max: 840 }),
        (instant, offset) => {
          expect(formatVisitDateTime(instant, offset)).toMatch(
            /^(0[1-9]|[12]\d|3[01])\/(0[1-9]|1[0-2])\/\d{4} ([01]\d|2[0-3]):[0-5]\d$/,
          );
        },
      ),
    );
  });

  it('moves exactly by the offset minutes (property)', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 946_684_800_000, max: 4_102_444_800_000 }), (instant) => {
        // Mismo instante con +60 min de desplazamiento equivale a una hora local más tarde.
        const base = formatVisitDateTime(instant, 0);
        const later = formatVisitDateTime(instant - 3_600_000, 60);
        expect(later).toBe(base);
      }),
    );
  });
});

describe('formatVisitClock', () => {
  it('shows only the local time of the day as hh:mm', () => {
    expect(formatVisitClock(Date.UTC(2026, 11, 4, 3, 15), COLOMBIA)).toBe('22:15');
  });

  it('pads the hour and the minute with zero', () => {
    expect(formatVisitClock(Date.UTC(2026, 2, 1, 0, 0), 0)).toBe('00:00');
    expect(formatVisitClock(Date.UTC(2026, 2, 1, 9, 7), 0)).toBe('09:07');
  });

  it('handles an offset to the east of UTC and a change of day', () => {
    expect(formatVisitClock(Date.UTC(2026, 11, 31, 22, 30), 330)).toBe('04:00');
  });

  it('is the end of the date and time of the visit', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 4_000_000_000_000 }),
        fc.integer({ min: -720, max: 840 }),
        (epochMs, offsetMin) => {
          const clock = formatVisitClock(epochMs, offsetMin);
          expect(formatVisitDateTime(epochMs, offsetMin).endsWith(clock)).toBe(true);
        },
      ),
    );
  });

  it('refuses an instant that is not a date', () => {
    expect(() => formatVisitClock(Number.NaN, 0)).toThrow(RangeError);
  });
});
