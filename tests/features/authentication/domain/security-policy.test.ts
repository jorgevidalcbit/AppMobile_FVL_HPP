/**
 * Guards the current values of the security policy. They are PENDIENTE de
 * FVL: when FVL defines them, this test must change on purpose.
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

import {
  LOCK_AFTER_BACKGROUND_MS,
  MAX_PIN_ATTEMPTS,
  OFFLINE_MAX_DAYS,
  PIN_LOCK_STEPS_MS,
  PIN_VALIDITY_DAYS,
  securityPolicy,
  SIMPLE_PIN_PATTERNS,
} from '../../../../src/features/authentication/domain/security-policy';

const SECOND = 1000;
const MINUTE = 60 * SECOND;

describe('securityPolicy', () => {
  it('uses the values approved until FVL decides', () => {
    expect(MAX_PIN_ATTEMPTS).toBe(5);
    expect(PIN_LOCK_STEPS_MS).toEqual([30 * SECOND, MINUTE, 5 * MINUTE, 15 * MINUTE, 30 * MINUTE]);
    expect(PIN_VALIDITY_DAYS).toBe(90);
    expect(SIMPLE_PIN_PATTERNS).toEqual(['repeated', 'ascending', 'descending']);
    expect(OFFLINE_MAX_DAYS).toBe(60);
    expect(LOCK_AFTER_BACKGROUND_MS).toBeNull();
    expect(securityPolicy).toEqual({
      maxPinAttempts: 5,
      pinLockStepsMs: [30 * SECOND, MINUTE, 5 * MINUTE, 15 * MINUTE, 30 * MINUTE],
      pinValidityDays: 90,
      simplePinPatterns: ['repeated', 'ascending', 'descending'],
      offlineMaxDays: 60,
      lockAfterBackgroundMs: null,
    });
  });

  it('locks in steps that never decrease and end at 30 minutes (CA-E05.4)', () => {
    for (let index = 1; index < PIN_LOCK_STEPS_MS.length; index += 1) {
      expect(PIN_LOCK_STEPS_MS[index]).toBeGreaterThanOrEqual(PIN_LOCK_STEPS_MS[index - 1] ?? 0);
    }
    expect(PIN_LOCK_STEPS_MS[PIN_LOCK_STEPS_MS.length - 1]).toBe(30 * MINUTE);
  });
});
