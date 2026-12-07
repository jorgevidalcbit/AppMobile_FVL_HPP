/**
 * Keeps the PIN verifier (salt and hash), the failed attempts counter and the time until which
 * the PIN is locked in the system secure store; they survive a restart. The PIN itself is never
 * stored.
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

import { isRecord } from '../../../core/network/api-envelope';
import { asStorageError, type SecureStorage } from '../../../core/storage/secure-storage';
import type { PinStore, PinVerifier } from '../application/ports';

const VERIFIER_KEY = 'fvl.pin.verifier';
const ATTEMPTS_KEY = 'fvl.pin.failed-attempts';
const LOCKED_UNTIL_KEY = 'fvl.pin.locked-until';

const parseVerifier = (raw: string): PinVerifier | null => {
  try {
    const data: unknown = JSON.parse(raw);
    return isRecord(data) && typeof data.salt === 'string' && typeof data.hash === 'string'
      ? {
          salt: data.salt,
          hash: data.hash,
          createdAt: typeof data.createdAt === 'number' ? data.createdAt : 0,
        }
      : null;
  } catch {
    return null;
  }
};

const guarded = async <T>(operation: () => Promise<T>): Promise<T> => {
  try {
    return await operation();
  } catch (error) {
    throw asStorageError(error);
  }
};

export const createSecurePinStore = (storage: SecureStorage): PinStore => ({
  loadVerifier: () =>
    guarded(async () => {
      const raw = await storage.getItem(VERIFIER_KEY);
      return raw === null ? null : parseVerifier(raw);
    }),
  saveVerifier: (verifier) =>
    guarded(() => storage.setItem(VERIFIER_KEY, JSON.stringify(verifier))),
  // Un contador ilegible cuenta como agotado: nunca debe regalar intentos.
  loadFailedAttempts: () =>
    guarded(async () => {
      const raw = await storage.getItem(ATTEMPTS_KEY);
      if (raw === null) {
        return 0;
      }
      return /^\d+$/.test(raw) ? Number(raw) : Number.MAX_SAFE_INTEGER;
    }),
  saveFailedAttempts: (attempts) => guarded(() => storage.setItem(ATTEMPTS_KEY, String(attempts))),
  // Una hora ilegible se trata como «sin bloqueo»: el contador de fallos, que sí se conserva, vuelve a
  // bloquear en el siguiente fallo con la duración que le corresponde.
  loadLockedUntil: () =>
    guarded(async () => {
      const raw = await storage.getItem(LOCKED_UNTIL_KEY);
      return raw !== null && /^\d+$/.test(raw) ? Number(raw) : null;
    }),
  saveLockedUntil: (lockedUntil) =>
    guarded(() =>
      lockedUntil === null
        ? storage.deleteItem(LOCKED_UNTIL_KEY)
        : storage.setItem(LOCKED_UNTIL_KEY, String(lockedUntil)),
    ),
  clear: () =>
    guarded(async () => {
      await Promise.all([
        storage.deleteItem(VERIFIER_KEY),
        storage.deleteItem(ATTEMPTS_KEY),
        storage.deleteItem(LOCKED_UNTIL_KEY),
      ]);
    }),
});
