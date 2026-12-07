/**
 * Tests for the texts of the PIN lock countdown: the clock on screen and the spoken time.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import {
  formatLockClock,
  lockSecondsLeft,
  spokenLockTime,
} from '../../../../src/features/authentication/presentation/lock-time';

describe('lockSecondsLeft', () => {
  it.each([
    [0, 0],
    [-5, 0],
    [1, 1],
    [999, 1],
    [1000, 1],
    [1001, 2],
    [30_000, 30],
  ])('rounds %i ms up to %i seconds', (ms, seconds) => {
    expect(lockSecondsLeft(ms)).toBe(seconds);
  });
});

describe('formatLockClock', () => {
  it.each([
    [0, '00:00'],
    [1, '00:01'],
    [30_000, '00:30'],
    [59_001, '01:00'],
    [60_000, '01:00'],
    [5 * 60_000, '05:00'],
    [30 * 60_000, '30:00'],
    [90_500, '01:31'],
  ])('shows %i ms as %s', (ms, expected) => {
    expect(formatLockClock(ms)).toBe(expected);
  });

  it('never shows 00:00 while there is time left', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 1_800_000 }), (ms) => {
        expect(formatLockClock(ms)).not.toBe('00:00');
      }),
    );
  });

  it('always has the mm:ss shape', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 3_600_000 }), (ms) => {
        expect(formatLockClock(ms)).toMatch(/^\d{2}:[0-5]\d$/);
      }),
    );
  });
});

describe('spokenLockTime', () => {
  it.each([
    [1, '1 segundo'],
    [1000, '1 segundo'],
    [30_000, '30 segundos'],
    [59_000, '59 segundos'],
    [60_000, '1 minuto'],
    [61_000, '2 minutos'],
    [5 * 60_000, '5 minutos'],
    [30 * 60_000, '30 minutos'],
  ])('says %i ms as «%s»', (ms, expected) => {
    expect(spokenLockTime(ms)).toBe(expected);
  });

  it('never says the digits of a PIN: only time units appear', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 1_800_000 }), (ms) => {
        expect(spokenLockTime(ms)).toMatch(/^\d+ (segundos?|minutos?)$/);
      }),
    );
  });
});
