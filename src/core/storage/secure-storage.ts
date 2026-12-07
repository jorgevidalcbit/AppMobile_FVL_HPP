/**
 * Thin adapter over the system secure store (Keychain on iOS, Keystore on Android).
 * Every failure is reported as an AppError with code 'storage'. Two variants:
 * the general one (available after the first unlock, so background refreshes
 * work) and the strict one for the database key (only while the device is
 * unlocked).
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

import * as SecureStore from 'expo-secure-store';

import { createAppError, isAppError, type AppError } from '../errors/app-error';

export type SecureStorage = {
  readonly getItem: (key: string) => Promise<string | null>;
  readonly setItem: (key: string, value: string) => Promise<void>;
  readonly deleteItem: (key: string) => Promise<void>;
};

// THIS_DEVICE_ONLY evita que los valores viajen a otro equipo al restaurar un respaldo.
const optionsFor = (
  keychainAccessible: SecureStore.KeychainAccessibilityConstant,
): SecureStore.SecureStoreOptions => ({ keychainAccessible });

export const asStorageError = (error: unknown): AppError =>
  isAppError(error) ? error : createAppError('storage', 'Secure storage failed');

const guarded = async <T>(operation: () => Promise<T>): Promise<T> => {
  try {
    return await operation();
  } catch (error) {
    throw asStorageError(error);
  }
};

const createSecureStorage = (options: SecureStore.SecureStoreOptions): SecureStorage => ({
  getItem: (key) => guarded(() => SecureStore.getItemAsync(key, options)),
  setItem: (key, value) => guarded(() => SecureStore.setItemAsync(key, value, options)),
  deleteItem: (key) => guarded(() => SecureStore.deleteItemAsync(key, options)),
});

export const secureStorage: SecureStorage = createSecureStorage(
  optionsFor(SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY),
);

// Para la llave de la base: con el equipo bloqueado la lectura falla (no devuelve vacío), así que nunca dispara la cuarentena.
export const strictSecureStorage: SecureStorage = createSecureStorage(
  optionsFor(SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY),
);
