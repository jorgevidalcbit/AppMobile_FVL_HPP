/**
 * Encryption key of the local database: 32 random bytes from expo-crypto,
 * kept in hex in the secure store. It is never derived from the PIN, which has
 * only 10,000 combinations and changes with the user.
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

import { getRandomBytesAsync } from 'expo-crypto';

import { createAppError } from '../../../core/errors/app-error';
import type { SecureStorage } from '../../../core/storage/secure-storage';

export type DatabaseKeyStore = {
  readonly loadOrCreate: () => Promise<string>;
  readonly clear: () => Promise<void>;
  // Aparta la llave actual bajo una etiqueta (para la base en cuarentena) y deja el lugar libre.
  readonly retire: (label: string) => Promise<void>;
};

export const DATABASE_KEY_STORAGE_KEY = 'fvl.offline.db-key';
const LABEL_PATTERN = /^[A-Za-z0-9._-]{1,40}$/;

export const retiredKeyStorageKey = (label: string): string =>
  `${DATABASE_KEY_STORAGE_KEY}.retired-${label}`;
const KEY_BYTES = 32;
const KEY_PATTERN = /^[0-9a-f]{64}$/;

export const isValidDatabaseKey = (value: string): boolean => KEY_PATTERN.test(value);

const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

export const createDatabaseKeyStore = (
  storage: SecureStorage,
  randomBytes: (count: number) => Promise<Uint8Array> = getRandomBytesAsync,
): DatabaseKeyStore => ({
  loadOrCreate: async () => {
    const stored = await storage.getItem(DATABASE_KEY_STORAGE_KEY);
    if (stored !== null && isValidDatabaseKey(stored)) {
      return stored;
    }
    // Una llave ausente o dañada no abre la base existente; la apertura se encarga de recrearla.
    const key = toHex(await randomBytes(KEY_BYTES));
    await storage.setItem(DATABASE_KEY_STORAGE_KEY, key);
    return key;
  },
  clear: () => storage.deleteItem(DATABASE_KEY_STORAGE_KEY),
  retire: async (label) => {
    // La etiqueta forma parte del nombre en el almacén: solo caracteres seguros.
    if (!LABEL_PATTERN.test(label)) {
      throw createAppError('invalid-input', 'Invalid key label');
    }
    const stored = await storage.getItem(DATABASE_KEY_STORAGE_KEY);
    if (stored !== null && isValidDatabaseKey(stored)) {
      await storage.setItem(retiredKeyStorageKey(label), stored);
    }
    await storage.deleteItem(DATABASE_KEY_STORAGE_KEY);
  },
});
