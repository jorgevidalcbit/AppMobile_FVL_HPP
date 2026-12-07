/**
 * Property tests (PBT-01) for the PIN rules: the temporary lock never decreases, never exceeds
 * its cap and does not exist while free attempts remain; the comparison agrees with equality.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import {
  constantTimeEqual,
  isPinFormatValid,
  lockDuration,
  lockRemainingMs,
  remainingAttempts,
} from '../../../../src/features/authentication/domain/pin-rules';
import {
  PIN_LOCK_STEPS_MS,
  securityPolicy,
} from '../../../../src/features/authentication/domain/security-policy';

const CAP_MS = Math.max(...PIN_LOCK_STEPS_MS);
const failures = fc.integer({ min: 0, max: 10_000 });

describe('lockDuration', () => {
  it('is 0 while free attempts remain', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: securityPolicy.maxPinAttempts - 1 }), (count) => {
        expect(lockDuration(count, securityPolicy)).toBe(0);
      }),
    );
  });

  it('never decreases as failures grow', async () => {
    await fc.assert(
      fc.property(failures, failures, (first, second) => {
        const low = Math.min(first, second);
        const high = Math.max(first, second);
        expect(lockDuration(low, securityPolicy)).toBeLessThanOrEqual(
          lockDuration(high, securityPolicy),
        );
      }),
    );
  });

  it('never exceeds the cap and is a configured step when it locks', async () => {
    await fc.assert(
      fc.property(failures, (count) => {
        const duration = lockDuration(count, securityPolicy);
        expect(duration).toBeLessThanOrEqual(CAP_MS);
        if (duration > 0) {
          expect(PIN_LOCK_STEPS_MS).toContain(duration);
        }
      }),
    );
  });

  it('locks on every failure from the first one that uses up the free attempts', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: securityPolicy.maxPinAttempts, max: 10_000 }), (count) => {
        expect(lockDuration(count, securityPolicy)).toBeGreaterThan(0);
      }),
    );
  });
});

describe('lockRemainingMs', () => {
  it('is never negative and never above the time that was set', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 2_000_000_000 }),
        fc.integer({ min: 0, max: 2_000_000_000 }),
        (lockedUntil, now) => {
          const remaining = lockRemainingMs(lockedUntil, now);
          expect(remaining).toBeGreaterThanOrEqual(0);
          expect(remaining).toBeLessThanOrEqual(lockedUntil);
        },
      ),
    );
  });

  it('is 0 once the clock reaches the lock time', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1_000_000 }),
        fc.integer({ min: 0, max: 1_000_000 }),
        (lockedUntil, extra) => {
          expect(lockRemainingMs(lockedUntil, lockedUntil + extra)).toBe(0);
        },
      ),
    );
  });
});

describe('remainingAttempts', () => {
  it('is between 0 and the maximum and decreases with failures', async () => {
    await fc.assert(
      fc.property(failures, fc.integer({ min: 1, max: 50 }), (count, max) => {
        const left = remainingAttempts(count, max);
        expect(left).toBeGreaterThanOrEqual(0);
        expect(left).toBeLessThanOrEqual(max);
        expect(remainingAttempts(count + 1, max)).toBeLessThanOrEqual(left);
      }),
    );
  });
});

describe('constantTimeEqual', () => {
  it('agrees with strict equality for any pair of texts', async () => {
    await fc.assert(
      fc.property(fc.string(), fc.string(), (left, right) => {
        expect(constantTimeEqual(left, right)).toBe(left === right);
      }),
    );
  });

  it('is reflexive and symmetric', async () => {
    await fc.assert(
      fc.property(fc.string(), fc.string(), (left, right) => {
        expect(constantTimeEqual(left, left)).toBe(true);
        expect(constantTimeEqual(left, right)).toBe(constantTimeEqual(right, left));
      }),
    );
  });
});

describe('isPinFormatValid', () => {
  it('accepts exactly the texts of four digits', async () => {
    await fc.assert(
      fc.property(fc.string({ maxLength: 8 }), (text) => {
        expect(isPinFormatValid(text)).toBe(/^[0-9]{4}$/.test(text));
      }),
    );
  });

  it('accepts every four digit text', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 9999 }), (value) => {
        expect(isPinFormatValid(String(value).padStart(4, '0'))).toBe(true);
      }),
    );
  });
});
