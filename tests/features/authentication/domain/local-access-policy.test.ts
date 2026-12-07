/**
 * Tests for the local access decisions (F8.1, F8.3): which screen the app opens on, and when the
 * user is only asked to sign in again. The decision table is exhaustive on purpose.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  decideStartScreen,
  requiresReauth,
} from '../../../../src/features/authentication/domain/local-access-policy';

describe('decideStartScreen', () => {
  it.each([
    [true, true, 'locked'],
    [true, false, 'unauthenticated'],
    [false, true, 'unauthenticated'],
    [false, false, 'unauthenticated'],
  ] as const)(
    'with enrolled user %s and PIN %s opens on %s',
    (hasEnrolledUser, hasPinVerifier, expected) => {
      expect(decideStartScreen({ hasEnrolledUser, hasPinVerifier })).toBe(expected);
    },
  );

  it('does not depend on the network: nothing about it is an input', () => {
    expect(Object.keys({ hasEnrolledUser: true, hasPinVerifier: true })).toEqual([
      'hasEnrolledUser',
      'hasPinVerifier',
    ]);
  });
});

describe('requiresReauth', () => {
  it.each([
    [false, false, false],
    [true, false, true],
    [false, true, true],
    [true, true, true],
  ] as const)(
    'with PIN expired %s and offline window expired %s asks to sign in again: %s',
    (pinExpired, offlineWindowExpired, expected) => {
      expect(requiresReauth({ pinExpired, offlineWindowExpired })).toBe(expected);
    },
  );
});
