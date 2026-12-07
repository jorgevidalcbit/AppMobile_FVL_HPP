/**
 * Tests for the PIN store over the secure storage port: verifier, failed attempts counter and the
 * time until which the PIN is locked.
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

import { createSecurePinStore } from '../../../../src/features/authentication/infrastructure/secure-pin-store';
import { createFakeSecureStorage, failing, verifierFor } from '../../../support/fakes';

const VERIFIER_KEY = 'fvl.pin.verifier';
const ATTEMPTS_KEY = 'fvl.pin.failed-attempts';
const LOCKED_UNTIL_KEY = 'fvl.pin.locked-until';

describe('createSecurePinStore', () => {
  it('stores the verifier and the counter in their own keys, never the PIN', async () => {
    const storage = createFakeSecureStorage();
    const store = createSecurePinStore(storage);
    await store.saveVerifier(verifierFor('4831'));
    await store.saveFailedAttempts(2);
    expect([...storage.values.keys()].sort()).toEqual([ATTEMPTS_KEY, VERIFIER_KEY]);
    expect(JSON.parse(storage.values.get(VERIFIER_KEY) ?? '')).toEqual(verifierFor('4831'));
    expect(await store.loadVerifier()).toEqual(verifierFor('4831'));
    expect(await store.loadFailedAttempts()).toBe(2);
  });

  it('starts with no verifier, zero attempts and no lock', async () => {
    const store = createSecurePinStore(createFakeSecureStorage());
    expect(await store.loadVerifier()).toBeNull();
    expect(await store.loadFailedAttempts()).toBe(0);
    expect(await store.loadLockedUntil()).toBeNull();
  });

  it('invalidates the PIN by clearing verifier, counter and lock', async () => {
    const storage = createFakeSecureStorage();
    const store = createSecurePinStore(storage);
    await store.saveVerifier(verifierFor('4831'));
    await store.saveFailedAttempts(4);
    await store.saveLockedUntil(123_456);
    await store.clear();
    expect(storage.values.size).toBe(0);
  });

  describe('lock time', () => {
    it('is stored in its own key as plain milliseconds, nothing about the PIN', async () => {
      const storage = createFakeSecureStorage();
      const store = createSecurePinStore(storage);
      await store.saveLockedUntil(1_700_000_031_000);
      expect([...storage.values.keys()]).toEqual([LOCKED_UNTIL_KEY]);
      expect(storage.values.get(LOCKED_UNTIL_KEY)).toBe('1700000031000');
      expect(await store.loadLockedUntil()).toBe(1_700_000_031_000);
    });

    it('is removed when saving null, which lifts the lock', async () => {
      const storage = createFakeSecureStorage();
      const store = createSecurePinStore(storage);
      await store.saveLockedUntil(5);
      await store.saveLockedUntil(null);
      expect(storage.values.has(LOCKED_UNTIL_KEY)).toBe(false);
      expect(await store.loadLockedUntil()).toBeNull();
    });

    it('survives a restart: a new store over the same storage reads it', async () => {
      const storage = createFakeSecureStorage();
      await createSecurePinStore(storage).saveLockedUntil(77_000);
      expect(await createSecurePinStore(storage).loadLockedUntil()).toBe(77_000);
    });

    it.each(['abc', '-1', '1.5', ''])(
      'reads an unreadable time %j as no lock: the stored counter locks again on the next failure',
      async (raw) => {
        const store = createSecurePinStore(createFakeSecureStorage({ [LOCKED_UNTIL_KEY]: raw }));
        expect(await store.loadLockedUntil()).toBeNull();
      },
    );

    it('keeps the counter when the lock time is unreadable, so no attempts are given back', async () => {
      const storage = createFakeSecureStorage({ [LOCKED_UNTIL_KEY]: 'x', [ATTEMPTS_KEY]: '6' });
      const store = createSecurePinStore(storage);
      expect(await store.loadLockedUntil()).toBeNull();
      expect(await store.loadFailedAttempts()).toBe(6);
    });
  });

  it('reads a verifier saved without creation date as created at 0, so it counts as expired', async () => {
    const raw = JSON.stringify({ userId: 'u', salt: 's', hash: 'h' });
    const store = createSecurePinStore(createFakeSecureStorage({ [VERIFIER_KEY]: raw }));
    expect(await store.loadVerifier()).toEqual({ salt: 's', hash: 'h', createdAt: 0 });
  });

  it.each([
    ['invalid JSON', '{'],
    ['missing hash', JSON.stringify({ userId: 'u', salt: 's' })],
    ['a numeric salt', JSON.stringify({ userId: 'u', salt: 1, hash: 'h' })],
    ['an array', JSON.stringify(['u', 's', 'h'])],
  ])('reads %s as no verifier', async (_label, raw) => {
    const store = createSecurePinStore(createFakeSecureStorage({ [VERIFIER_KEY]: raw }));
    expect(await store.loadVerifier()).toBeNull();
  });

  it.each(['abc', '-1', '1.5', ''])(
    'treats an unreadable counter %j as exhausted, never as zero',
    async (raw) => {
      const store = createSecurePinStore(createFakeSecureStorage({ [ATTEMPTS_KEY]: raw }));
      expect(await store.loadFailedAttempts()).toBeGreaterThan(1_000_000);
    },
  );

  it('reports storage on every failed operation', async () => {
    const store = createSecurePinStore({
      getItem: failing,
      setItem: failing,
      deleteItem: failing,
    });
    await expect(store.loadVerifier()).rejects.toMatchObject({ code: 'storage' });
    await expect(store.saveVerifier(verifierFor('1'))).rejects.toMatchObject({ code: 'storage' });
    await expect(store.loadFailedAttempts()).rejects.toMatchObject({ code: 'storage' });
    await expect(store.saveFailedAttempts(1)).rejects.toMatchObject({ code: 'storage' });
    await expect(store.loadLockedUntil()).rejects.toMatchObject({ code: 'storage' });
    await expect(store.saveLockedUntil(1)).rejects.toMatchObject({ code: 'storage' });
    await expect(store.saveLockedUntil(null)).rejects.toMatchObject({ code: 'storage' });
    await expect(store.clear()).rejects.toMatchObject({ code: 'storage' });
  });
});
