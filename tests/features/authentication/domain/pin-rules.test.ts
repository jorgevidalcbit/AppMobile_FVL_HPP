/**
 * Tests for the PIN rules: format, attempts, the growing temporary lock and constant-time comparison.
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

import {
  constantTimeEqual,
  isPinExpired,
  isPinFormatValid,
  isSimplePin,
  lockDuration,
  lockRemainingMs,
  PIN_LENGTH,
  remainingAttempts,
} from '../../../../src/features/authentication/domain/pin-rules';

describe('isPinFormatValid', () => {
  it('requires exactly four digits', () => {
    expect(PIN_LENGTH).toBe(4);
    expect(isPinFormatValid('4831')).toBe(true);
  });

  it.each(['', '123', '12345', '12a4', ' 1234', '12.4', '１２３４'])('rejects %j', (pin) => {
    expect(isPinFormatValid(pin)).toBe(false);
  });
});

describe('free PIN', () => {
  it.each(['1234', '1111', '0000', '9876'])('accepts %s: only the format is checked', (pin) => {
    expect(isPinFormatValid(pin)).toBe(true);
  });
});

describe('remainingAttempts', () => {
  it('counts down and never goes below zero', () => {
    expect(remainingAttempts(0, 10)).toBe(10);
    expect(remainingAttempts(9, 10)).toBe(1);
    expect(remainingAttempts(12, 10)).toBe(0);
  });
});

describe('constantTimeEqual', () => {
  it.each([
    ['abc', 'abc', true],
    ['abc', 'abd', false],
    ['abc', 'ab', false],
    ['', '', true],
    ['', 'a', false],
  ])('compares %j and %j as %s', (left, right, expected) => {
    expect(constantTimeEqual(left, right)).toBe(expected);
  });

  it('reads every character of both values', () => {
    const left = { length: 3, charCodeAt: jest.fn(() => 97) };
    const right = { length: 3, charCodeAt: jest.fn(() => 98) };
    constantTimeEqual(left as unknown as string, right as unknown as string);
    expect(left.charCodeAt).toHaveBeenCalledTimes(3);
    expect(right.charCodeAt).toHaveBeenCalledTimes(3);
  });
});

const ALL_PATTERNS = ['repeated', 'ascending', 'descending'] as const;
const DAY = 24 * 60 * 60 * 1000;

describe('isSimplePin', () => {
  it.each([
    ['1111', 'repeated'],
    ['0000', 'repeated'],
    ['1234', 'ascending'],
    ['6789', 'ascending'],
    ['3456', 'ascending'],
    ['0123', 'ascending'],
    ['4321', 'descending'],
    ['9876', 'descending'],
  ] as const)('detects %s as %s', (pin, pattern) => {
    expect(isSimplePin(pin, [pattern])).toBe(true);
    expect(isSimplePin(pin, ALL_PATTERNS)).toBe(true);
  });

  it.each(['4831', '1357', '2580', '1212', '1123', '8901', '2109'])('accepts %s', (pin) => {
    expect(isSimplePin(pin, ALL_PATTERNS)).toBe(false);
  });

  it('only checks the configured patterns', () => {
    expect(isSimplePin('1234', ['repeated'])).toBe(false);
    expect(isSimplePin('1111', ['ascending', 'descending'])).toBe(false);
  });

  it('is disabled with null or with no patterns', () => {
    expect(isSimplePin('1111', null)).toBe(false);
    expect(isSimplePin('1234', [])).toBe(false);
  });
});

describe('isPinExpired', () => {
  it('expires exactly when the validity days have passed', () => {
    expect(isPinExpired(0, 90 * DAY - 1, 90)).toBe(false);
    expect(isPinExpired(0, 90 * DAY, 90)).toBe(true);
  });

  it('never expires with the rule disabled', () => {
    expect(isPinExpired(0, 10_000 * DAY, null)).toBe(false);
  });
});

describe('lockDuration', () => {
  const policy = {
    maxPinAttempts: 5,
    pinLockStepsMs: [30_000, 60_000, 300_000, 900_000, 1_800_000],
  };

  it.each([0, 1, 4])('is 0 with %i failures: the free attempts are not over', (failures) => {
    expect(lockDuration(failures, policy)).toBe(0);
  });

  it.each([
    [5, 30_000],
    [6, 60_000],
    [7, 300_000],
    [8, 900_000],
    [9, 1_800_000],
    [10, 1_800_000],
    [500, 1_800_000],
  ])('is the step for %i failures: %i ms, never above the cap', (failures, expected) => {
    expect(lockDuration(failures, policy)).toBe(expected);
  });

  it('never locks when the policy has no steps', () => {
    expect(lockDuration(50, { maxPinAttempts: 5, pinLockStepsMs: [] })).toBe(0);
  });

  it('starts at the configured number of free attempts', () => {
    expect(lockDuration(2, { maxPinAttempts: 3, pinLockStepsMs: [10] })).toBe(0);
    expect(lockDuration(3, { maxPinAttempts: 3, pinLockStepsMs: [10] })).toBe(10);
  });

  it('uses the current policy by default', () => {
    expect(lockDuration(4)).toBe(0);
    expect(lockDuration(5)).toBe(30_000);
  });
});

describe('lockRemainingMs', () => {
  it('is 0 without lock', () => {
    expect(lockRemainingMs(null, 1_000)).toBe(0);
  });

  it('counts down until the lock time and stops at 0', () => {
    expect(lockRemainingMs(31_000, 1_000)).toBe(30_000);
    expect(lockRemainingMs(31_000, 31_000)).toBe(0);
    expect(lockRemainingMs(31_000, 99_000)).toBe(0);
  });
});
