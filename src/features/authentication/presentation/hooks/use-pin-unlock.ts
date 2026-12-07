/**
 * Unlocking with the PIN: hands it to the use case, keeps only the typed length, runs the countdown
 * of the temporary lock (which survives a restart because it is read from the secure store when the
 * screen opens) and offers the "Usar correo" shortcut when online. Nothing here sends the user to
 * the login or deletes anything: a lock only makes them wait or use their email.
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

import { useCallback, useEffect, useState } from 'react';

import { createAppError } from '../../../../core/errors/app-error';
import { errorMessage } from '../../../../core/errors/error-catalog';
import { useIsOffline } from '../../../../shared/hooks/use-is-offline';
import { getAuthServices } from '../../infrastructure/auth-services';
import {
  lockedPinMessage,
  PIN_UNLOCKED_AGAIN_MESSAGE,
  toUnexpectedMessage,
  wrongPinMessage,
} from '../auth-messages';
import { useAuthStore } from '../auth-store';
import { toErrorMessage } from '../error-messages';
import { formatLockClock, spokenLockTime } from '../lock-time';
import { usePinInput, type PinInput } from './use-pin-input';

const USE_EMAIL_MESSAGE = errorMessage('N-15');
const COUNTDOWN_TICK_MS = 1000;

export type PinUnlockController = PinInput & {
  readonly message: string | null;
  readonly isVerifying: boolean;
  readonly isWrongPin: boolean;
  readonly remainingAttempts: number | null;
  // Bloqueo temporal en marcha: el teclado no recibe dígitos y la cuenta regresiva corre.
  readonly isLocked: boolean;
  // Texto con el reloj «mm:ss», para mostrar; cambia cada segundo.
  readonly lockMessage: string | null;
  // La misma frase con el tiempo hablado; no cambia durante el bloqueo, así se anuncia una sola vez.
  readonly lockAnnouncement: string | null;
  // Aviso de que el bloqueo terminó (se anuncia como alerta).
  readonly unlockedAgainMessage: string | null;
  readonly useEmail: () => void;
};

type LockState = {
  readonly endsAt: number;
  readonly announcement: string;
};

export const usePinUnlock = (): PinUnlockController => {
  const setStatus = useAuthStore((state) => state.setStatus);
  const openLogin = useAuthStore((state) => state.openLogin);
  const [message, setMessage] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isWrongPin, setIsWrongPin] = useState(false);
  const [remainingAttempts, setRemainingAttempts] = useState<number | null>(null);
  const [lock, setLock] = useState<LockState | null>(null);
  const [lockLeftMs, setLockLeftMs] = useState(0);
  const [unlockedAgain, setUnlockedAgain] = useState(false);

  const startLock = useCallback((remainingMs: number): void => {
    setUnlockedAgain(false);
    setLockLeftMs(remainingMs);
    setLock({
      endsAt: Date.now() + remainingMs,
      announcement: lockedPinMessage(spokenLockTime(remainingMs)),
    });
  }, []);

  // El bloqueo se guardó en el almacén seguro: al abrir la pantalla (o la app) sigue corriendo.
  useEffect(() => {
    let active = true;
    getAuthServices()
      .pinLockRemaining()
      .then((remainingMs) => {
        if (active && remainingMs > 0) {
          startLock(remainingMs);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [startLock]);

  const lockEndsAt = lock?.endsAt ?? null;
  useEffect(() => {
    if (lockEndsAt === null) {
      return undefined;
    }
    const tick = (): void => {
      const left = Math.max(0, lockEndsAt - Date.now());
      setLockLeftMs(left);
      if (left === 0) {
        setLock(null);
        setUnlockedAgain(true);
      }
    };
    const timer = setInterval(tick, COUNTDOWN_TICK_MS);
    return () => clearInterval(timer);
  }, [lockEndsAt]);

  const verify = useCallback(
    async (pin: string): Promise<void> => {
      setIsVerifying(true);
      setMessage(null);
      setIsWrongPin(false);
      setRemainingAttempts(null);
      setUnlockedAgain(false);
      try {
        const outcome = await getAuthServices().unlockWithPin(pin);
        switch (outcome.kind) {
          case 'unlocked':
            setStatus('authenticated');
            return;
          case 'wrong':
            setIsWrongPin(true);
            setRemainingAttempts(outcome.remainingAttempts);
            setMessage(wrongPinMessage(outcome.remainingAttempts));
            return;
          case 'locked':
            startLock(outcome.remainingMs);
            return;
          case 'not-enrolled':
            openLogin();
            return;
        }
      } catch (error) {
        setMessage(toUnexpectedMessage(error));
      } finally {
        setIsVerifying(false);
      }
    },
    [openLogin, setStatus, startLock],
  );

  const isLocked = lock !== null;
  const onComplete = useCallback((pin: string): void => void verify(pin), [verify]);
  const input = usePinInput(onComplete, isVerifying || isLocked);

  const isOffline = useIsOffline();

  const useEmail = useCallback((): void => {
    if (isOffline) {
      setMessage(toErrorMessage(createAppError('network', 'Offline'), USE_EMAIL_MESSAGE));
      return;
    }
    setMessage(null);
    openLogin({ fromPin: true });
  }, [isOffline, openLogin]);

  return {
    ...input,
    message,
    isVerifying,
    isWrongPin,
    remainingAttempts,
    isLocked,
    lockMessage: isLocked ? lockedPinMessage(formatLockClock(lockLeftMs)) : null,
    lockAnnouncement: lock?.announcement ?? null,
    unlockedAgainMessage: unlockedAgain ? PIN_UNLOCKED_AGAIN_MESSAGE : null,
    useEmail,
  };
};
