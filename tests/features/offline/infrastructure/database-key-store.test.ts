/**
 * Tests for the database encryption key kept in the secure store.
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

import {
  createDatabaseKeyStore,
  DATABASE_KEY_STORAGE_KEY,
  isValidDatabaseKey,
  retiredKeyStorageKey,
} from '../../../../src/features/offline/infrastructure/database-key-store';
import { createFakeSecureStorage } from '../../../support/fakes';
import { sequentialBytes } from '../../../support/offline-fakes';

jest.mock('expo-crypto', () => ({
  getRandomBytesAsync: jest.fn(async (count: number) => new Uint8Array(count).fill(171)),
}));

describe('createDatabaseKeyStore', () => {
  it('creates a 32-byte random key in hex once and then reuses it', async () => {
    const storage = createFakeSecureStorage();
    const randomBytes = jest.fn(sequentialBytes());
    const keys = createDatabaseKeyStore(storage, randomBytes);
    const first = await keys.loadOrCreate();
    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(randomBytes).toHaveBeenCalledWith(32);
    expect(storage.values.get(DATABASE_KEY_STORAGE_KEY)).toBe(first);
    expect(await keys.loadOrCreate()).toBe(first);
    expect(randomBytes).toHaveBeenCalledTimes(1);
  });

  it('replaces a damaged stored key', async () => {
    const storage = createFakeSecureStorage({ [DATABASE_KEY_STORAGE_KEY]: 'not-a-key' });
    const key = await createDatabaseKeyStore(storage, sequentialBytes()).loadOrCreate();
    expect(isValidDatabaseKey(key)).toBe(true);
  });

  it('uses expo-crypto by default', async () => {
    const key = await createDatabaseKeyStore(createFakeSecureStorage()).loadOrCreate();
    expect(key).toBe('ab'.repeat(32));
  });

  it('clears the key', async () => {
    const storage = createFakeSecureStorage();
    const keys = createDatabaseKeyStore(storage, sequentialBytes());
    await keys.loadOrCreate();
    await keys.clear();
    expect(storage.values.size).toBe(0);
  });

  it('retires the current key under a label and frees its place', async () => {
    const storage = createFakeSecureStorage();
    const keys = createDatabaseKeyStore(storage, sequentialBytes());
    const key = await keys.loadOrCreate();
    await keys.retire('1700');
    expect(storage.values.get(retiredKeyStorageKey('1700'))).toBe(key);
    expect(storage.values.has(DATABASE_KEY_STORAGE_KEY)).toBe(false);
  });

  it('retires nothing when the stored key is missing or damaged, but still frees the place', async () => {
    const storage = createFakeSecureStorage({ [DATABASE_KEY_STORAGE_KEY]: 'not-a-key' });
    await createDatabaseKeyStore(storage, sequentialBytes()).retire('9');
    expect(storage.values.size).toBe(0);
  });

  it('rejects labels that are not safe as part of a storage name', async () => {
    const keys = createDatabaseKeyStore(createFakeSecureStorage(), sequentialBytes());
    await expect(keys.retire('con espacio')).rejects.toMatchObject({ code: 'invalid-input' });
    await expect(keys.retire('')).rejects.toMatchObject({ code: 'invalid-input' });
  });
});
