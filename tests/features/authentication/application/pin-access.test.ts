/**
 * Tests for enrolling and unlocking with the PIN: the attempts counter, the growing temporary
 * lock that survives a restart, the expired PIN or session that still unlocks and asks to sign in
 * again, and the fact that nothing but time ever lifts the lock without an email sign in.
 *
 * @author Juan David Romero
 * @version 2.0.0
 */

import {
  enrollPin,
  readPinLock,
  unlockWithPin,
} from '../../../../src/features/authentication/application/pin-access';
import type { PinHasher } from '../../../../src/features/authentication/application/ports';
import { lockDuration } from '../../../../src/features/authentication/domain/pin-rules';
import {
  PIN_LOCK_STEPS_MS,
  securityPolicy,
} from '../../../../src/features/authentication/domain/security-policy';
import {
  createFakePinStore,
  createFakeUserStore,
  fakeHasher,
  USER,
  verifierFor,
} from '../../../support/fakes';

const DAY = 24 * 60 * 60 * 1000;
const MINUTE = 60_000;
const NO_SIMPLE_RULE = { simplePinPatterns: null };
const PIN = '4831';
const WRONG = '0000';

describe('enrollPin', () => {
  it('stores salt and hash bound to the enrolled user and resets the counter and the lock', async () => {
    const pinStore = createFakePinStore({ attempts: 7, lockedUntil: 99 });
    const userStore = createFakeUserStore({ user: USER, lastServerValidationAt: 1 });
    expect(
      await enrollPin({
        pinStore,
        hasher: fakeHasher,
        userStore,
        now: () => 1,
        policy: NO_SIMPLE_RULE,
      })(PIN),
    ).toEqual({
      kind: 'enrolled',
    });
    expect(pinStore.current()).toEqual({
      verifier: verifierFor(PIN),
      attempts: 0,
      lockedUntil: null,
    });
  });

  it.each(['1234', '1111'])('enrolls %s: any four digits are accepted', async (pin) => {
    const pinStore = createFakePinStore();
    const outcome = await enrollPin({
      pinStore,
      hasher: fakeHasher,
      userStore: createFakeUserStore({ user: USER, lastServerValidationAt: 1 }),
      now: () => 1,
      policy: NO_SIMPLE_RULE,
    })(pin);
    expect(outcome).toEqual({ kind: 'enrolled' });
    expect(pinStore.current().verifier).toEqual(verifierFor(pin));
  });

  it.each(['12', '12345', '12a4'])('rejects %s by format without storing anything', async (pin) => {
    const pinStore = createFakePinStore();
    const outcome = await enrollPin({
      pinStore,
      hasher: fakeHasher,
      userStore: createFakeUserStore({ user: USER, lastServerValidationAt: 1 }),
      now: () => 1,
      policy: NO_SIMPLE_RULE,
    })(pin);
    expect(outcome).toEqual({ kind: 'rejected' });
    expect(pinStore.current().verifier).toBeNull();
  });

  it('fails when there is no enrolled user', async () => {
    await expect(
      enrollPin({
        pinStore: createFakePinStore(),
        hasher: fakeHasher,
        userStore: createFakeUserStore(),
        now: () => 1,
        policy: NO_SIMPLE_RULE,
      })(PIN),
    ).rejects.toMatchObject({ code: 'unknown' });
  });
});

describe('enrollPin security policy', () => {
  const enroll = (
    simplePinPatterns: Parameters<typeof enrollPin>[0]['policy']['simplePinPatterns'],
  ) => {
    const pinStore = createFakePinStore();
    const run = enrollPin({
      pinStore,
      hasher: fakeHasher,
      userStore: createFakeUserStore({ user: USER, lastServerValidationAt: 1 }),
      now: () => 42,
      policy: { simplePinPatterns },
    });
    return { run, pinStore };
  };

  it('stores when the PIN was created, for its validity', async () => {
    const { run, pinStore } = enroll(null);
    await run(PIN);
    expect(pinStore.current().verifier?.createdAt).toBe(42);
  });

  it.each(['1111', '1234', '9876'])(
    'rejects %s as too simple when the rule is enabled, storing nothing',
    async (pin) => {
      const { run, pinStore } = enroll(['repeated', 'ascending', 'descending']);
      expect(await run(pin)).toEqual({ kind: 'too-simple' });
      expect(pinStore.current().verifier).toBeNull();
    },
  );

  it('accepts a simple PIN whose pattern is not configured', async () => {
    const { run } = enroll(['repeated']);
    expect(await run('1234')).toEqual({ kind: 'enrolled' });
  });
});

type SetupOptions = {
  readonly attempts?: number;
  readonly lockedUntil?: number | null;
  readonly lastServerValidationAt?: number;
  readonly now?: { current: number };
  readonly offlineMaxDays?: number | null;
  readonly pinValidityDays?: number | null;
  readonly createdAt?: number;
  readonly hasher?: PinHasher;
  readonly maxPinAttempts?: number;
};

const setup = (options: SetupOptions = {}) => {
  const clock = options.now ?? { current: 1 };
  const pinStore = createFakePinStore({
    verifier: verifierFor(PIN, options.createdAt ?? 1),
    attempts: options.attempts ?? 0,
    lockedUntil: options.lockedUntil ?? null,
  });
  const userStore = createFakeUserStore({
    user: USER,
    lastServerValidationAt: options.lastServerValidationAt ?? 0,
  });
  const policy = {
    maxPinAttempts: options.maxPinAttempts ?? 3,
    pinLockStepsMs: PIN_LOCK_STEPS_MS,
    offlineMaxDays: options.offlineMaxDays ?? null,
    pinValidityDays: options.pinValidityDays ?? null,
  };
  const run = unlockWithPin({
    pinStore,
    hasher: options.hasher ?? fakeHasher,
    userStore,
    now: () => clock.current,
    policy,
  });
  return { run, pinStore, clock, policy };
};

describe('unlockWithPin', () => {
  it('unlocks with the right PIN and resets the counter and the lock', async () => {
    const { run, pinStore } = setup({ attempts: 2 });
    expect(await run(PIN)).toEqual({ kind: 'unlocked', requiresReauth: false });
    expect(pinStore.current()).toMatchObject({ attempts: 0, lockedUntil: null });
  });

  it('reports the remaining attempts after a wrong PIN, without locking yet', async () => {
    const { run, pinStore } = setup();
    expect(await run(WRONG)).toEqual({ kind: 'wrong', remainingAttempts: 2 });
    expect(pinStore.current()).toMatchObject({ attempts: 1, lockedUntil: null });
  });

  it('stores the increased counter before comparing', async () => {
    const pinStore = createFakePinStore({ verifier: verifierFor(PIN), attempts: 1 });
    let attemptsWhileHashing = -1;
    const spyHasher: PinHasher = {
      ...fakeHasher,
      hash: async (pin, salt) => {
        attemptsWhileHashing = pinStore.current().attempts;
        return fakeHasher.hash(pin, salt);
      },
    };
    await unlockWithPin({
      pinStore,
      hasher: spyHasher,
      userStore: createFakeUserStore({ user: USER, lastServerValidationAt: 0 }),
      now: () => 1,
      policy: { ...securityPolicy, maxPinAttempts: 3, offlineMaxDays: null, pinValidityDays: null },
    })(PIN);
    expect(attemptsWhileHashing).toBe(2);
  });

  it('keeps the attempt counted if the check is interrupted after storing it', async () => {
    const interrupted: PinHasher = {
      ...fakeHasher,
      hash: async () => {
        throw new Error('app closed');
      },
    };
    const { run, pinStore } = setup({ hasher: interrupted });
    await expect(run(PIN)).rejects.toThrow('app closed');
    expect(pinStore.current().attempts).toBe(1);
  });

  it('reports not-enrolled without a verifier', async () => {
    const run = unlockWithPin({
      pinStore: createFakePinStore(),
      hasher: fakeHasher,
      userStore: createFakeUserStore({ user: USER, lastServerValidationAt: 0 }),
      now: () => 1,
      policy: { ...securityPolicy, maxPinAttempts: 3, offlineMaxDays: null, pinValidityDays: null },
    });
    expect(await run(PIN)).toEqual({ kind: 'not-enrolled' });
  });

  it('unlocks with the device PIN, which carries no user data', async () => {
    const { run, pinStore } = setup();
    expect(Object.keys(pinStore.current().verifier ?? {}).sort()).toEqual([
      'createdAt',
      'hash',
      'salt',
    ]);
    expect(await run(PIN)).toEqual({ kind: 'unlocked', requiresReauth: false });
  });
});

describe('temporary lock (CA-E05.4)', () => {
  it('locks for 30 seconds on the failure that uses up the free attempts and stores the time first', async () => {
    const { run, pinStore } = setup({ attempts: 2, now: { current: 1_000 } });
    expect(await run(WRONG)).toEqual({ kind: 'locked', remainingMs: 30_000 });
    expect(pinStore.current()).toMatchObject({ attempts: 3, lockedUntil: 31_000 });
  });

  it('does not count the attempts made while it is locked, not even the right PIN', async () => {
    const { run, pinStore } = setup({ attempts: 3, lockedUntil: 31_000, now: { current: 1_000 } });
    expect(await run(PIN)).toEqual({ kind: 'locked', remainingMs: 30_000 });
    expect(await run(WRONG)).toEqual({ kind: 'locked', remainingMs: 30_000 });
    expect(pinStore.current()).toMatchObject({ attempts: 3, lockedUntil: 31_000 });
  });

  it('lets the right PIN in when the time is over and clears the lock', async () => {
    const { run, pinStore } = setup({ attempts: 3, lockedUntil: 31_000, now: { current: 31_000 } });
    expect(await run(PIN)).toEqual({ kind: 'unlocked', requiresReauth: false });
    expect(pinStore.current()).toMatchObject({ attempts: 0, lockedUntil: null });
  });

  it('locks for longer on each further failure, up to 30 minutes', async () => {
    const { run, clock } = setup({ attempts: 2, maxPinAttempts: 3 });
    const durations: number[] = [];
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const outcome = await run(WRONG);
      expect(outcome.kind).toBe('locked');
      durations.push(outcome.kind === 'locked' ? outcome.remainingMs : 0);
      clock.current += durations[durations.length - 1] ?? 0;
    }
    expect(durations).toEqual([
      30_000,
      MINUTE,
      5 * MINUTE,
      15 * MINUTE,
      30 * MINUTE,
      30 * MINUTE,
      30 * MINUTE,
      30 * MINUTE,
    ]);
  });

  it('survives a restart: a new use case over the same store keeps the lock', async () => {
    const first = setup({ attempts: 2, now: { current: 5_000 } });
    await first.run(WRONG);
    const restarted = unlockWithPin({
      pinStore: first.pinStore,
      hasher: fakeHasher,
      userStore: createFakeUserStore({ user: USER, lastServerValidationAt: 0 }),
      now: () => 10_000,
      policy: first.policy,
    });
    expect(await restarted(PIN)).toEqual({ kind: 'locked', remainingMs: 25_000 });
  });

  it('never deletes the PIN, the session or clinical data when it locks', async () => {
    const { run, pinStore } = setup({ attempts: 8 });
    await run(WRONG);
    expect(pinStore.current().verifier).toEqual(verifierFor(PIN, 1));
  });

  it('does not let a clock set back extend the lock beyond the longest step', async () => {
    const { run } = setup({ attempts: 3, lockedUntil: 10 * DAY, now: { current: 0 } });
    expect(await run(PIN)).toEqual({ kind: 'locked', remainingMs: 30 * MINUTE });
  });

  it('uses the same durations as lockDuration', async () => {
    const { run, policy } = setup({ attempts: 4, maxPinAttempts: 5 });
    const outcome = await run(WRONG);
    expect(outcome).toEqual({ kind: 'locked', remainingMs: lockDuration(5, policy) });
  });

  describe('readPinLock', () => {
    it('is 0 without lock and the remaining time while it runs', async () => {
      const pinStore = createFakePinStore({ lockedUntil: null });
      const read = readPinLock({ pinStore, now: () => 1_000, policy: securityPolicy });
      expect(await read()).toBe(0);
      await pinStore.saveLockedUntil(31_000);
      expect(await read()).toBe(30_000);
      await pinStore.saveLockedUntil(500);
      expect(await read()).toBe(0);
    });

    it('never reports more than the longest step', async () => {
      const pinStore = createFakePinStore({ lockedUntil: 100 * DAY });
      const read = readPinLock({ pinStore, now: () => 0, policy: securityPolicy });
      expect(await read()).toBe(30 * MINUTE);
    });
  });
});

describe('expired PIN or session (CA-E05.3): they still unlock and ask to sign in again', () => {
  const DAY_MS = DAY;

  it('lets the PIN in while inside the offline window', async () => {
    const { run } = setup({
      offlineMaxDays: 7,
      lastServerValidationAt: 0,
      now: { current: 7 * DAY_MS },
    });
    expect(await run(PIN)).toEqual({ kind: 'unlocked', requiresReauth: false });
  });

  it('unlocks after the offline window, asking to sign in again, and resets the counter', async () => {
    const { run, pinStore } = setup({
      offlineMaxDays: 7,
      lastServerValidationAt: 0,
      now: { current: 7 * DAY_MS + 1 },
      attempts: 1,
    });
    expect(await run(PIN)).toEqual({ kind: 'unlocked', requiresReauth: true });
    expect(pinStore.current()).toMatchObject({ verifier: verifierFor(PIN, 1), attempts: 0 });
  });

  it('never asks while the window is disabled (null)', async () => {
    const { run } = setup({
      offlineMaxDays: null,
      lastServerValidationAt: 0,
      now: { current: 999 * DAY_MS },
    });
    expect(await run(PIN)).toEqual({ kind: 'unlocked', requiresReauth: false });
  });

  it('unlocks with an expired PIN, keeping it and asking to sign in again', async () => {
    const { run, pinStore } = setup({
      createdAt: 0,
      now: { current: 90 * DAY_MS },
      pinValidityDays: 90,
      attempts: 2,
    });
    expect(await run(PIN)).toEqual({ kind: 'unlocked', requiresReauth: true });
    expect(pinStore.current().verifier).not.toBeNull();
  });

  it('still counts a wrong PIN when it is also expired', async () => {
    const { run, pinStore } = setup({
      createdAt: 0,
      now: { current: 91 * DAY_MS },
      pinValidityDays: 90,
    });
    expect(await run(WRONG)).toEqual({ kind: 'wrong', remainingAttempts: 2 });
    expect(pinStore.current().attempts).toBe(1);
  });

  it('keeps the PIN valid the day before it expires', async () => {
    const { run } = setup({ createdAt: 0, now: { current: 90 * DAY_MS - 1 }, pinValidityDays: 90 });
    expect(await run(PIN)).toEqual({ kind: 'unlocked', requiresReauth: false });
  });

  it('never expires the PIN when the validity is disabled', async () => {
    const { run } = setup({ createdAt: 0, now: { current: 3650 * DAY_MS }, pinValidityDays: null });
    expect(await run(PIN)).toEqual({ kind: 'unlocked', requiresReauth: false });
  });

  it('unlocks offline: only the PIN and the local stores are involved', async () => {
    const { run } = setup({
      lastServerValidationAt: 0,
      now: { current: 59 * DAY_MS },
      pinValidityDays: 90,
      offlineMaxDays: 60,
    });
    expect(await run(PIN)).toEqual({ kind: 'unlocked', requiresReauth: false });
  });
});
