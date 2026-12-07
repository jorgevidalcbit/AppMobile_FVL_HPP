/**
 * Tests for the PIN hooks: double entry with automatic save on the fourth digit, unlock outcomes,
 * the temporary lock with its countdown and the "Usar correo" shortcut.
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

import { act, renderHook } from '@testing-library/react-native';

import { createAppError } from '../../../../../src/core/errors/app-error';
import type { AuthServices } from '../../../../../src/features/authentication/infrastructure/auth-services';
import { useAuthStore } from '../../../../../src/features/authentication/presentation/auth-store';
import { usePinInput } from '../../../../../src/features/authentication/presentation/hooks/use-pin-input';
import { usePinSetup } from '../../../../../src/features/authentication/presentation/hooks/use-pin-setup';
import { usePinUnlock } from '../../../../../src/features/authentication/presentation/hooks/use-pin-unlock';
import { fakeServices } from '../../../../support/fake-services';

const mockServices: { current: AuthServices } = { current: fakeServices() };

const mockOffline = { current: false };

jest.mock('../../../../../src/shared/hooks/use-is-offline', () => ({
  useIsOffline: () => mockOffline.current,
}));

jest.mock('../../../../../src/features/authentication/infrastructure/auth-services', () => ({
  getAuthServices: () => mockServices.current,
}));

type Typing = { readonly pressDigit: (digit: string) => void };

const type = async (result: { readonly current: Typing }, pin: string): Promise<void> => {
  for (const digit of pin) {
    await act(async () => result.current.pressDigit(digit));
  }
};

const pressWith = async (
  result: { readonly current: Typing & { readonly submit: () => void } },
  pin: string,
): Promise<void> => {
  await type(result, pin);
  await act(async () => result.current.submit());
};

beforeEach(() => {
  mockOffline.current = false;
  mockServices.current = fakeServices();
  useAuthStore.setState({
    status: 'locked',
    login: { reason: null },
  });
});

describe('usePinInput', () => {
  it('without automatic submit keeps at most 4 digits until submit hands them over', async () => {
    const onComplete = jest.fn();
    const { result } = await renderHook(() => usePinInput(onComplete, false, false));
    await type(result, '48319');
    expect(result.current.length).toBe(4);
    expect(result.current.isComplete).toBe(true);
    expect(onComplete).not.toHaveBeenCalled();
    await act(async () => result.current.submit());
    expect(onComplete).toHaveBeenCalledWith('4831');
    expect(result.current.length).toBe(0);
  });

  it('ignores submit while incomplete or disabled', async () => {
    const onComplete = jest.fn();
    const { result, rerender } = await renderHook(
      ({ disabled }: { disabled: boolean }) => usePinInput(onComplete, disabled, false),
      { initialProps: { disabled: false } },
    );
    await type(result, '483');
    await act(async () => result.current.submit());
    await type(result, '1');
    await rerender({ disabled: true });
    await act(async () => result.current.submit());
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('hands the PIN over once on the fourth digit and empties the buffer', async () => {
    const onComplete = jest.fn();
    const { result } = await renderHook(() => usePinInput(onComplete, false));
    await type(result, '483');
    expect(result.current.length).toBe(3);
    expect(onComplete).not.toHaveBeenCalled();
    await type(result, '1');
    expect(onComplete).toHaveBeenCalledWith('4831');
    expect(result.current.length).toBe(0);
  });

  it('deletes, clears and ignores anything that is not a digit', async () => {
    const onComplete = jest.fn();
    const { result } = await renderHook(() => usePinInput(onComplete, false));
    await type(result, '4a8');
    expect(result.current.length).toBe(2);
    await act(async () => result.current.deleteDigit());
    expect(result.current.length).toBe(1);
    await act(async () => result.current.clear());
    expect(result.current.length).toBe(0);
  });

  it('ignores digits while disabled', async () => {
    const onComplete = jest.fn();
    const { result } = await renderHook(() => usePinInput(onComplete, true));
    await type(result, '4831');
    expect(result.current.length).toBe(0);
    expect(onComplete).not.toHaveBeenCalled();
  });
});

describe('usePinSetup', () => {
  const createAndConfirm = async (
    result: { readonly current: Typing & { readonly submit: () => void } },
    first: string,
    second = first,
  ): Promise<void> => {
    await pressWith(result, first);
    await pressWith(result, second);
  };

  it('asks for the PIN twice and saves it only after both entries match', async () => {
    const { result } = await renderHook(() => usePinSetup());
    expect(result.current.step).toBe('create');
    await pressWith(result, '4831');
    expect(result.current.step).toBe('confirm');
    expect(mockServices.current.enrollPin).not.toHaveBeenCalled();
    await pressWith(result, '4831');
    expect(mockServices.current.enrollPin).toHaveBeenCalledWith('4831');
    expect(useAuthStore.getState().status).toBe('authenticated');
  });

  it('starts over with EX-11 when the confirmation does not match', async () => {
    const { result } = await renderHook(() => usePinSetup());
    await createAndConfirm(result, '4831', '4832');
    expect(result.current.message).toBe('Los PIN no coinciden. Intente de nuevo.');
    expect(result.current.step).toBe('create');
    expect(mockServices.current.enrollPin).not.toHaveBeenCalled();
    await createAndConfirm(result, '5927');
    expect(mockServices.current.enrollPin).toHaveBeenCalledWith('5927');
  });

  it('does not save with fewer than 4 digits', async () => {
    const { result } = await renderHook(() => usePinSetup());
    await type(result, '483');
    expect(result.current.isComplete).toBe(false);
    await act(async () => result.current.submit());
    expect(result.current.step).toBe('create');
    expect(result.current.length).toBe(3);
  });

  it('starts over with the reason when the use case rejects the PIN', async () => {
    mockServices.current = fakeServices({
      enrollPin: jest.fn(async () => ({ kind: 'rejected' as const })),
    });
    const { result } = await renderHook(() => usePinSetup());
    await createAndConfirm(result, '4831');
    expect(result.current.message).toBe('El PIN debe tener 4 dígitos.');
    expect(result.current.step).toBe('create');
    expect(useAuthStore.getState().status).toBe('locked');
  });

  it.each(['1111', '1234', '4321', '0000', '9876', '3456'])(
    'rejects %s on the first entry with EX-12, clears it and does not ask to confirm',
    async (simple) => {
      const { result } = await renderHook(() => usePinSetup());
      await pressWith(result, simple);
      expect(result.current.message).toBe(
        'El PIN es muy simple (por ejemplo 1111 o 1234). Elija otro.',
      );
      expect(result.current.step).toBe('create');
      expect(result.current.length).toBe(0);
      expect(mockServices.current.enrollPin).not.toHaveBeenCalled();
    },
  );

  it.each(['1357', '2580'])('accepts %s on the first entry and asks to confirm', async (pin) => {
    const { result } = await renderHook(() => usePinSetup());
    await pressWith(result, pin);
    expect(result.current.step).toBe('confirm');
    expect(result.current.message).toBeNull();
    await pressWith(result, pin);
    expect(mockServices.current.enrollPin).toHaveBeenCalledWith(pin);
  });

  it('starts over with EX-12 when the use case still finds it too simple', async () => {
    mockServices.current = fakeServices({
      enrollPin: jest.fn(async () => ({ kind: 'too-simple' as const })),
    });
    const { result } = await renderHook(() => usePinSetup());
    await createAndConfirm(result, '4831');
    expect(result.current.message).toBe(
      'El PIN es muy simple (por ejemplo 1111 o 1234). Elija otro.',
    );
    expect(result.current.step).toBe('create');
    expect(useAuthStore.getState().status).toBe('locked');
  });

  it('reports a storage failure and lets the user try again', async () => {
    mockServices.current = fakeServices({
      enrollPin: jest.fn(async () => {
        throw createAppError('storage', 'keychain');
      }),
    });
    const { result } = await renderHook(() => usePinSetup());
    await createAndConfirm(result, '4831');
    expect(result.current.message).toMatch(/almacenamiento seguro/);
    expect(result.current.isSaving).toBe(false);
    expect(result.current.step).toBe('create');
  });
});

describe('usePinUnlock', () => {
  it.each(['1234', '1111'])(
    'does not apply the simple PIN rule when unlocking with %s',
    async (pin) => {
      const { result } = await renderHook(() => usePinUnlock());
      await type(result, pin);
      expect(mockServices.current.unlockWithPin).toHaveBeenCalledWith(pin);
      expect(result.current.message).toBeNull();
      expect(useAuthStore.getState().status).toBe('authenticated');
    },
  );

  it('unlocks on the fourth digit', async () => {
    const { result } = await renderHook(() => usePinUnlock());
    await type(result, '4831');
    expect(mockServices.current.unlockWithPin).toHaveBeenCalledWith('4831');
    expect(useAuthStore.getState().status).toBe('authenticated');
  });

  it.each([
    [9, 'PIN incorrecto. Le quedan 9 intentos.'],
    [1, 'PIN incorrecto. Le queda 1 intento.'],
  ])('shows %i remaining attempts', async (remaining, message) => {
    mockServices.current = fakeServices({
      unlockWithPin: jest.fn(async () => ({
        kind: 'wrong' as const,
        remainingAttempts: remaining,
      })),
    });
    const { result } = await renderHook(() => usePinUnlock());
    await type(result, '0000');
    expect(result.current.message).toBe(message);
    expect(result.current.isWrongPin).toBe(true);
    expect(result.current.remainingAttempts).toBe(remaining);
    expect(useAuthStore.getState().status).toBe('locked');
  });

  it('clears the wrong PIN mark when the next attempt is checked', async () => {
    const unlockWithPin = jest
      .fn()
      .mockResolvedValueOnce({ kind: 'wrong' as const, remainingAttempts: 9 })
      .mockResolvedValueOnce({ kind: 'unlocked' as const, requiresReauth: false });
    mockServices.current = fakeServices({ unlockWithPin });
    const { result } = await renderHook(() => usePinUnlock());
    await type(result, '0000');
    expect(result.current.isWrongPin).toBe(true);
    await type(result, '4831');
    expect(result.current.isWrongPin).toBe(false);
    expect(useAuthStore.getState().status).toBe('authenticated');
  });

  it('unlocks even when the PIN or the session expired: the notice is published by the services', async () => {
    mockServices.current = fakeServices({
      unlockWithPin: jest.fn(async () => ({ kind: 'unlocked' as const, requiresReauth: true })),
    });
    const { result } = await renderHook(() => usePinUnlock());
    await type(result, '4831');
    expect(useAuthStore.getState().status).toBe('authenticated');
    expect(useAuthStore.getState().login.reason).toBeNull();
    expect(result.current.message).toBeNull();
  });

  it('opens the PIN reset when the device has no PIN for this user', async () => {
    mockServices.current = fakeServices({
      unlockWithPin: jest.fn(async () => ({ kind: 'not-enrolled' as const })),
    });
    const { result } = await renderHook(() => usePinUnlock());
    await type(result, '4831');
    expect(useAuthStore.getState()).toMatchObject({
      status: 'unauthenticated',
      login: { reason: null, fromPin: false },
    });
  });

  it('reports storage failures on the PIN screen', async () => {
    mockServices.current = fakeServices({
      unlockWithPin: jest.fn(async () => {
        throw createAppError('storage', 'keychain');
      }),
    });
    const { result } = await renderHook(() => usePinUnlock());
    await type(result, '4831');
    expect(result.current.message).toMatch(/almacenamiento seguro/);
  });

  it('takes the email shortcut keeping the PIN when online', async () => {
    const { result } = await renderHook(() => usePinUnlock());
    await act(async () => result.current.useEmail());
    expect(useAuthStore.getState()).toMatchObject({
      status: 'unauthenticated',
      login: { reason: null, fromPin: true },
    });
    expect(mockServices.current.unlockWithPin).not.toHaveBeenCalled();
  });

  it('stays on the PIN screen with the network message when offline', async () => {
    mockOffline.current = true;
    const { result } = await renderHook(() => usePinUnlock());
    await act(async () => result.current.useEmail());
    expect(result.current.message).toBe('No hay conexión a internet.');
    expect(useAuthStore.getState().status).toBe('locked');
  });
});

describe('usePinUnlock temporary lock', () => {
  const FIRST_LOCK = { kind: 'locked' as const, remainingMs: 30_000 };

  const lockedServices = (remainingMs = 30_000) =>
    fakeServices({
      unlockWithPin: jest.fn(async () => ({ kind: 'locked' as const, remainingMs })),
    });

  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const advance = async (ms: number): Promise<void> => {
    await act(async () => {
      jest.advanceTimersByTime(ms);
    });
  };

  it('starts with no lock and no lock texts', async () => {
    const { result } = await renderHook(() => usePinUnlock());
    expect(result.current.isLocked).toBe(false);
    expect(result.current.lockMessage).toBeNull();
    expect(result.current.lockAnnouncement).toBeNull();
    expect(result.current.unlockedAgainMessage).toBeNull();
  });

  it('shows the clock and keeps the user on the PIN screen when the PIN gets locked', async () => {
    mockServices.current = fakeServices({ unlockWithPin: jest.fn(async () => FIRST_LOCK) });
    const { result } = await renderHook(() => usePinUnlock());
    await type(result, '0000');
    expect(result.current.isLocked).toBe(true);
    expect(result.current.lockMessage).toBe(
      'Demasiados intentos. Espere 00:30 o entre con su correo.',
    );
    expect(useAuthStore.getState().status).toBe('locked');
    expect(useAuthStore.getState().login.reason).toBeNull();
    expect(result.current.isWrongPin).toBe(false);
  });

  it('announces the lock once with the spoken time, which does not change while counting', async () => {
    mockServices.current = lockedServices();
    const { result } = await renderHook(() => usePinUnlock());
    await type(result, '0000');
    const announcement = 'Demasiados intentos. Espere 30 segundos o entre con su correo.';
    expect(result.current.lockAnnouncement).toBe(announcement);
    await advance(5_000);
    expect(result.current.lockMessage).toBe(
      'Demasiados intentos. Espere 00:25 o entre con su correo.',
    );
    expect(result.current.lockAnnouncement).toBe(announcement);
  });

  it('counts down every second', async () => {
    mockServices.current = lockedServices();
    const { result } = await renderHook(() => usePinUnlock());
    await type(result, '0000');
    await advance(1_000);
    expect(result.current.lockMessage).toContain('00:29');
    await advance(9_000);
    expect(result.current.lockMessage).toContain('00:20');
  });

  it('takes no digits while locked, not even the right PIN', async () => {
    mockServices.current = lockedServices();
    const { result } = await renderHook(() => usePinUnlock());
    await type(result, '0000');
    expect(mockServices.current.unlockWithPin).toHaveBeenCalledTimes(1);
    await type(result, '4831');
    expect(result.current.length).toBe(0);
    expect(mockServices.current.unlockWithPin).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().status).toBe('locked');
  });

  it('lifts the lock when the time is over, announces it and takes digits again', async () => {
    const unlockWithPin = jest
      .fn()
      .mockResolvedValueOnce(FIRST_LOCK)
      .mockResolvedValueOnce({ kind: 'unlocked' as const, requiresReauth: false });
    mockServices.current = fakeServices({ unlockWithPin });
    const { result } = await renderHook(() => usePinUnlock());
    await type(result, '0000');
    await advance(30_000);
    expect(result.current.isLocked).toBe(false);
    expect(result.current.lockMessage).toBeNull();
    expect(result.current.lockAnnouncement).toBeNull();
    expect(result.current.unlockedAgainMessage).toBe('Ya puede ingresar su PIN de nuevo.');
    await type(result, '4831');
    expect(unlockWithPin).toHaveBeenCalledTimes(2);
    expect(result.current.unlockedAgainMessage).toBeNull();
    expect(useAuthStore.getState().status).toBe('authenticated');
  });

  it('keeps counting after a restart: it reads the remaining time when the screen opens', async () => {
    mockServices.current = fakeServices({ pinLockRemaining: jest.fn(async () => 20_000) });
    const { result } = await renderHook(() => usePinUnlock());
    expect(result.current.isLocked).toBe(true);
    expect(result.current.lockMessage).toContain('00:20');
    expect(result.current.lockAnnouncement).toBe(
      'Demasiados intentos. Espere 20 segundos o entre con su correo.',
    );
    expect(mockServices.current.unlockWithPin).not.toHaveBeenCalled();
  });

  it('does not lock when the stored lock already ended', async () => {
    mockServices.current = fakeServices({ pinLockRemaining: jest.fn(async () => 0) });
    const { result } = await renderHook(() => usePinUnlock());
    expect(result.current.isLocked).toBe(false);
    expect(result.current.unlockedAgainMessage).toBeNull();
  });

  it('opens normally when the lock time cannot be read: the use case still enforces it', async () => {
    mockServices.current = fakeServices({
      pinLockRemaining: jest.fn(async () => {
        throw createAppError('storage', 'keychain');
      }),
    });
    const { result } = await renderHook(() => usePinUnlock());
    expect(result.current.isLocked).toBe(false);
    expect(result.current.message).toBeNull();
  });

  it('uses the same text format for a longer lock', async () => {
    mockServices.current = lockedServices(30 * 60_000);
    const { result } = await renderHook(() => usePinUnlock());
    await type(result, '0000');
    expect(result.current.lockMessage).toContain('30:00');
    expect(result.current.lockAnnouncement).toContain('30 minutos');
  });

  it('keeps the email shortcut available while locked, with the PIN and the session untouched', async () => {
    mockServices.current = lockedServices();
    const { result } = await renderHook(() => usePinUnlock());
    await type(result, '0000');
    await act(async () => result.current.useEmail());
    expect(useAuthStore.getState()).toMatchObject({
      status: 'unauthenticated',
      login: { reason: null, fromPin: true },
    });
    expect(mockServices.current.signOut).not.toHaveBeenCalled();
  });

  it('locks again for longer on the next failure once the first lock ended', async () => {
    const unlockWithPin = jest
      .fn()
      .mockResolvedValueOnce(FIRST_LOCK)
      .mockResolvedValueOnce({ kind: 'locked' as const, remainingMs: 60_000 });
    mockServices.current = fakeServices({ unlockWithPin });
    const { result } = await renderHook(() => usePinUnlock());
    await type(result, '0000');
    await advance(30_000);
    await type(result, '0000');
    expect(result.current.isLocked).toBe(true);
    expect(result.current.lockMessage).toContain('01:00');
    expect(result.current.unlockedAgainMessage).toBeNull();
  });
});
