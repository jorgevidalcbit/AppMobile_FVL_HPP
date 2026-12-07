/**
 * Local access use cases: enrolling a PIN, unlocking with it and reading the lock that is running.
 * A wrong PIN counts before it is compared and, from the fifth failure on, locks the PIN for a
 * growing time that survives a restart. Nothing here deletes clinical data or the session, and a
 * PIN or session that expired still unlocks: it only asks to sign in again (CA-E05.3, CA-E05.4).
 *
 * @author Juan David Romero
 * @version 2.0.0
 */

import { createAppError } from '../../../core/errors/app-error';
import { requiresReauth } from '../domain/local-access-policy';
import {
  constantTimeEqual,
  isPinExpired,
  isPinFormatValid,
  isSimplePin,
  lockDuration,
  lockRemainingMs,
  remainingAttempts,
} from '../domain/pin-rules';
import type { SecurityPolicy } from '../domain/security-policy';
import { isOfflineWindowExpired } from '../domain/session-rules';
import type { EnrolledUserStore, PinHasher, PinStore } from './ports';

// rejected: no son exactamente 4 dígitos. too-simple: secuencia prohibida por la política.
export type EnrollPinOutcome =
  { readonly kind: 'enrolled' } | { readonly kind: 'rejected' } | { readonly kind: 'too-simple' };

// locked: el PIN está bloqueado `remainingMs` más; un intento durante el bloqueo no se cuenta.
// unlocked.requiresReauth: el PIN o la ventana sin red vencieron; se entra igual y se pide ingresar de nuevo.
export type UnlockOutcome =
  | { readonly kind: 'unlocked'; readonly requiresReauth: boolean }
  | { readonly kind: 'wrong'; readonly remainingAttempts: number }
  | { readonly kind: 'locked'; readonly remainingMs: number }
  | { readonly kind: 'not-enrolled' };

export type PinAccessDeps = {
  readonly pinStore: PinStore;
  readonly hasher: PinHasher;
  readonly userStore: EnrolledUserStore;
  readonly now: () => number;
};

export type EnrollPinDeps = PinAccessDeps & {
  readonly policy: Pick<SecurityPolicy, 'simplePinPatterns'>;
};

export type UnlockWithPinDeps = PinAccessDeps & {
  readonly policy: Pick<
    SecurityPolicy,
    'maxPinAttempts' | 'pinLockStepsMs' | 'offlineMaxDays' | 'pinValidityDays'
  >;
};

export type PinLockDeps = {
  readonly pinStore: PinStore;
  readonly now: () => number;
  readonly policy: Pick<SecurityPolicy, 'pinLockStepsMs'>;
};

// Un reloj atrasado no alarga el bloqueo más allá del tope de la política.
const cappedRemaining = (
  lockedUntil: number | null,
  now: number,
  policy: Pick<SecurityPolicy, 'pinLockStepsMs'>,
): number => Math.min(lockRemainingMs(lockedUntil, now), Math.max(0, ...policy.pinLockStepsMs));

export const enrollPin =
  ({ pinStore, hasher, userStore, now, policy }: EnrollPinDeps) =>
  async (pin: string): Promise<EnrollPinOutcome> => {
    if (!isPinFormatValid(pin)) {
      return { kind: 'rejected' };
    }
    if (isSimplePin(pin, policy.simplePinPatterns)) {
      return { kind: 'too-simple' };
    }
    const enrolled = await userStore.load();
    if (!enrolled) {
      throw createAppError('unknown', 'There is no enrolled user to protect with a PIN');
    }
    const salt = await hasher.createSalt();
    const hash = await hasher.hash(pin, salt);
    await pinStore.saveVerifier({ salt, hash, createdAt: now() });
    await Promise.all([pinStore.saveFailedAttempts(0), pinStore.saveLockedUntil(null)]);
    return { kind: 'enrolled' };
  };

export const unlockWithPin =
  ({ pinStore, hasher, userStore, now, policy }: UnlockWithPinDeps) =>
  async (pin: string): Promise<UnlockOutcome> => {
    const [verifier, enrolled] = await Promise.all([pinStore.loadVerifier(), userStore.load()]);
    if (!verifier || !enrolled) {
      return { kind: 'not-enrolled' };
    }
    const remainingMs = cappedRemaining(await pinStore.loadLockedUntil(), now(), policy);
    if (remainingMs > 0) {
      return { kind: 'locked', remainingMs };
    }
    const failed = (await pinStore.loadFailedAttempts()) + 1;
    // Se cuenta el intento antes de comparar: cerrar la app a mitad de la verificación no lo devuelve.
    await pinStore.saveFailedAttempts(failed);
    const candidate = await hasher.hash(pin, verifier.salt);
    if (!constantTimeEqual(candidate, verifier.hash)) {
      const duration = lockDuration(failed, policy);
      if (duration > 0) {
        // La hora de desbloqueo también se guarda antes de contestar, para que sobreviva un reinicio.
        await pinStore.saveLockedUntil(now() + duration);
        return { kind: 'locked', remainingMs: duration };
      }
      return { kind: 'wrong', remainingAttempts: remainingAttempts(failed, policy.maxPinAttempts) };
    }
    await Promise.all([pinStore.saveFailedAttempts(0), pinStore.saveLockedUntil(null)]);
    return {
      kind: 'unlocked',
      requiresReauth: requiresReauth({
        pinExpired: isPinExpired(verifier.createdAt, now(), policy.pinValidityDays),
        offlineWindowExpired: isOfflineWindowExpired(
          enrolled.lastServerValidationAt,
          now(),
          policy.offlineMaxDays,
        ),
      }),
    };
  };

// Cuánto falta para poder intentar el PIN de nuevo (0 sin bloqueo); la pantalla del PIN lo pide al abrir.
export const readPinLock =
  ({ pinStore, now, policy }: PinLockDeps) =>
  async (): Promise<number> =>
    cappedRemaining(await pinStore.loadLockedUntil(), now(), policy);
