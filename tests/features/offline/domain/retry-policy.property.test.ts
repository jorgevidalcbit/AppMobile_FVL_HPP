/**
 * Property tests (PBT-01) for the retry wait: it never decreases with the
 * attempts, stays between half and the whole nominal wait, and a Retry-After
 * can lengthen it but never past the 30-minute cap.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import {
  nominalDelayMs,
  RETRY_POLICY,
  retryDelayMs,
} from '../../../../src/features/offline/domain/retry-policy';

const attempts = fc.integer({ min: 1, max: 60 });
const random = fc.double({ min: 0, max: 0.999999, noNaN: true });
const seconds = fc.integer({ min: 0, max: 10 * 24 * 3_600 });

describe('retryDelayMs', () => {
  it('does not decrease when the attempts grow, with the same random value', async () => {
    await fc.assert(
      fc.property(attempts, attempts, random, (first, second, value) => {
        const [low, high] = first <= second ? [first, second] : [second, first];
        expect(retryDelayMs(low, value, RETRY_POLICY)).toBeLessThanOrEqual(
          retryDelayMs(high, value, RETRY_POLICY),
        );
      }),
    );
  });

  it('stays between half and the whole nominal wait and never beyond the cap', async () => {
    await fc.assert(
      fc.property(attempts, random, (count, value) => {
        const nominal = nominalDelayMs(count, RETRY_POLICY);
        const wait = retryDelayMs(count, value, RETRY_POLICY);
        expect(wait).toBeGreaterThanOrEqual(Math.floor(nominal / 2));
        expect(wait).toBeLessThanOrEqual(nominal);
        expect(wait).toBeLessThanOrEqual(RETRY_POLICY.maxDelayMs);
      }),
    );
  });

  it('honors a Retry-After that asks for more, but never past the cap', async () => {
    await fc.assert(
      fc.property(attempts, random, seconds, (count, value, retryAfter) => {
        const base = retryDelayMs(count, value, RETRY_POLICY);
        const wait = retryDelayMs(count, value, RETRY_POLICY, retryAfter);
        expect(wait).toBeGreaterThanOrEqual(base);
        expect(wait).toBeGreaterThanOrEqual(Math.min(retryAfter * 1_000, RETRY_POLICY.maxDelayMs));
        expect(wait).toBeLessThanOrEqual(RETRY_POLICY.maxDelayMs);
      }),
    );
  });

  it('ignores a Retry-After that is missing, negative or not finite', async () => {
    await fc.assert(
      fc.property(attempts, random, (count, value) => {
        const base = retryDelayMs(count, value, RETRY_POLICY);
        expect(retryDelayMs(count, value, RETRY_POLICY, null)).toBe(base);
        expect(retryDelayMs(count, value, RETRY_POLICY, undefined)).toBe(base);
        expect(retryDelayMs(count, value, RETRY_POLICY, -5)).toBe(base);
        expect(retryDelayMs(count, value, RETRY_POLICY, Number.NaN)).toBe(base);
        expect(retryDelayMs(count, value, RETRY_POLICY, Number.POSITIVE_INFINITY)).toBe(base);
      }),
    );
  });
});
