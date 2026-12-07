/**
 * Render tests for the screens: invalid configuration, PIN screens and the
 * reauthentication notice.
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { colors } from '../../../../../src/core/theme';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { AuthServices } from '../../../../../src/features/authentication/infrastructure/auth-services';
import { useAuthStore } from '../../../../../src/features/authentication/presentation/auth-store';
import { ConfigurationErrorScreen } from '../../../../../src/features/authentication/presentation/screens/configuration-error-screen';
import { PinSetupScreen } from '../../../../../src/features/authentication/presentation/screens/pin-setup-screen';
import { PinUnlockScreen } from '../../../../../src/features/authentication/presentation/screens/pin-unlock-screen';
import { ReauthBanner } from '../../../../../src/features/authentication/presentation/components/reauth-banner';
import { fakeServices } from '../../../../support/fake-services';
import { USER } from '../../../../support/fakes';

const mockServices: { current: AuthServices } = { current: fakeServices() };
const mockGetAuthServices = jest.fn(() => mockServices.current);

jest.mock('../../../../../src/features/authentication/infrastructure/auth-services', () => ({
  getAuthServices: () => mockGetAuthServices(),
}));

jest.mock('expo-router', () => ({ Stack: { Screen: () => null } }));

jest.mock('../../../../../src/shared/hooks/use-is-offline', () => ({ useIsOffline: () => false }));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '1.2.3' } },
}));

// La primera pantalla carga Paper e íconos en frío; con cobertura y CPU ocupada supera los 5 s por defecto.
jest.setTimeout(20_000);

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const renderScreen = (element: ReactElement) =>
  render(<SafeAreaProvider initialMetrics={METRICS}>{element}</SafeAreaProvider>);

const STANDARD = { reason: null };

beforeEach(() => {
  mockServices.current = fakeServices();
  mockGetAuthServices.mockClear();
  useAuthStore.setState({
    status: 'unauthenticated',
    syncStatus: 'sync-ok',
    user: null,
    misconfiguredVariable: null,
    login: STANDARD,
  });
});

describe('ConfigurationErrorScreen', () => {
  it('names the variable to fix', async () => {
    useAuthStore.setState({
      status: 'misconfigured',
      misconfiguredVariable: 'EXPO_PUBLIC_API_HOST',
    });
    await renderScreen(<ConfigurationErrorScreen />);
    expect(screen.getByText('Configuración inválida')).toBeTruthy();
    expect(screen.getByText('EXPO_PUBLIC_API_HOST')).toBeTruthy();
  });
});

describe('PIN screens', () => {
  it('has a labelled key for every digit, delete, and announces typed digits', async () => {
    useAuthStore.setState({ status: 'locked', user: USER });
    await renderScreen(<PinUnlockScreen />);
    for (const digit of '0123456789') {
      expect(screen.getByLabelText(`Dígito ${digit}`)).toBeTruthy();
    }
    expect(screen.getByLabelText('Borrar último dígito')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Dígito 4'));
    expect(screen.getByLabelText('1 de 4 dígitos ingresados')).toBeTruthy();
    expect(screen.getByText('Introduce tu PIN')).toBeTruthy();
  });

  it('puts delete bottom left and zero in the middle, with no confirm key', async () => {
    useAuthStore.setState({ status: 'locked', user: USER });
    await renderScreen(<PinUnlockScreen />);
    const labels = screen
      .getAllByRole('button')
      .map((button) => String(button.props.accessibilityLabel));
    const zero = labels.indexOf('Dígito 0');
    expect(labels.slice(zero - 2, zero + 2)).toEqual([
      'Dígito 9',
      'Borrar último dígito',
      'Dígito 0',
      'Usar correo',
    ]);
    expect(screen.queryByLabelText('Confirmar PIN')).toBeNull();
  });

  it('shows the wrong PIN message after the fourth digit', async () => {
    mockServices.current = fakeServices({
      unlockWithPin: jest.fn(async () => ({ kind: 'wrong' as const, remainingAttempts: 9 })),
    });
    useAuthStore.setState({ status: 'locked', user: USER });
    await renderScreen(<PinUnlockScreen />);
    for (const digit of '0000') {
      await fireEvent.press(screen.getByLabelText(`Dígito ${digit}`));
    }
    expect(screen.getByText('PIN incorrecto')).toBeTruthy();
    expect(screen.getByText('Le quedan 9 intentos.')).toBeTruthy();
    const [firstBox] = screen.getByLabelText('0 de 4 dígitos ingresados').children;
    expect(firstBox).toHaveStyle({ borderColor: colors.authPinError });
  });

  it('unlocks after the fourth digit', async () => {
    useAuthStore.setState({ status: 'locked', user: USER });
    await renderScreen(<PinUnlockScreen />);
    for (const digit of '4831') {
      await fireEvent.press(screen.getByLabelText(`Dígito ${digit}`));
    }
    expect(mockServices.current.unlockWithPin).toHaveBeenCalledWith('4831');
    expect(useAuthStore.getState().status).toBe('authenticated');
  });

  it('opens the email sign in from "Usar correo" without touching the PIN', async () => {
    useAuthStore.setState({ status: 'locked', user: USER });
    await renderScreen(<PinUnlockScreen />);
    await fireEvent.press(screen.getByLabelText('Usar correo'));
    expect(useAuthStore.getState()).toMatchObject({
      status: 'unauthenticated',
      login: { fromPin: true },
    });
  });

  it('does not check the PIN before the fourth digit', async () => {
    useAuthStore.setState({ status: 'locked', user: USER });
    await renderScreen(<PinUnlockScreen />);
    for (const digit of '483') {
      await fireEvent.press(screen.getByLabelText(`Dígito ${digit}`));
    }
    expect(mockServices.current.unlockWithPin).not.toHaveBeenCalled();
    expect(screen.getByLabelText('3 de 4 dígitos ingresados')).toBeTruthy();
  });

  it('asks for the PIN twice on the fourth digit and saves it, with no confirm key', async () => {
    useAuthStore.setState({ status: 'pin-setup', user: USER });
    await renderScreen(<PinSetupScreen />);
    expect(screen.getByText('Crea tu PIN')).toBeTruthy();
    expect(screen.queryByLabelText('Confirmar PIN')).toBeNull();
    for (const digit of '4831') {
      await fireEvent.press(screen.getByLabelText(`Dígito ${digit}`));
    }
    expect(screen.getByText('Confirma tu PIN')).toBeTruthy();
    expect(mockServices.current.enrollPin).not.toHaveBeenCalled();
    for (const digit of '4831') {
      await fireEvent.press(screen.getByLabelText(`Dígito ${digit}`));
    }
    expect(mockServices.current.enrollPin).toHaveBeenCalledWith('4831');
    expect(useAuthStore.getState().status).toBe('authenticated');
  });

  it('starts over with EX-11 on the screen when the confirmation differs', async () => {
    useAuthStore.setState({ status: 'pin-setup', user: USER });
    await renderScreen(<PinSetupScreen />);
    for (const digit of '48314832') {
      await fireEvent.press(screen.getByLabelText(`Dígito ${digit}`));
    }
    expect(screen.getByText('Los PIN no coinciden. Intente de nuevo.')).toBeTruthy();
    expect(screen.getByText('Crea tu PIN')).toBeTruthy();
    expect(mockServices.current.enrollPin).not.toHaveBeenCalled();
  });

  it('offers no way to skip the PIN creation', async () => {
    useAuthStore.setState({ status: 'pin-setup', user: USER });
    await renderScreen(<PinSetupScreen />);
    const labels = screen.getAllByRole('button').map((button) => button.props.accessibilityLabel);
    expect(
      labels.every((label) =>
        /^(Dígito \d|Borrar último dígito|Confirmar PIN)$/.test(String(label)),
      ),
    ).toBe(true);
  });

  it('shows the "Usar correo" link, without "Volver" nor the password link', async () => {
    useAuthStore.setState({ status: 'locked', user: USER });
    await renderScreen(<PinUnlockScreen />);
    expect(screen.queryByLabelText('Volver')).toBeNull();
    expect(screen.getByLabelText('Usar correo')).toBeTruthy();
    expect(screen.queryByLabelText('Olvidé mi PIN')).toBeNull();
    expect(screen.queryByLabelText('Usar usuario y contraseña')).toBeNull();
    expect(screen.queryByLabelText('Reestablecer PIN')).toBeNull();
    expect(screen.queryByLabelText('Guardar PIN')).toBeNull();
  });
});

describe('PIN lock screen (CA-E05.4)', () => {
  const LOCK_TEXT = 'Demasiados intentos. Espere 00:30 o entre con su correo.';
  const SPOKEN_TEXT = 'Demasiados intentos. Espere 30 segundos o entre con su correo.';

  const lockedServices = () => fakeServices({ pinLockRemaining: jest.fn(async () => 30_000) });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('shows the countdown with a fixed spoken text when it opens during a lock', async () => {
    mockServices.current = lockedServices();
    useAuthStore.setState({ status: 'locked', user: USER });
    await renderScreen(<PinUnlockScreen />);
    expect(screen.getByTestId('pin-lock-countdown')).toHaveTextContent(LOCK_TEXT);
    const notice = screen.getByTestId('pin-lock-notice');
    expect(notice.props.accessibilityLabel).toBe(SPOKEN_TEXT);
    expect(notice.props.accessibilityRole).toBe('alert');
    expect(notice.props.accessibilityLiveRegion).toBe('polite');
  });

  it('disables the keys while locked and keeps the email shortcut enabled', async () => {
    mockServices.current = lockedServices();
    useAuthStore.setState({ status: 'locked', user: USER });
    await renderScreen(<PinUnlockScreen />);
    expect(screen.getByTestId('pin-pad-digit-4')).toBeDisabled();
    expect(screen.getByTestId('pin-pad-delete')).toBeDisabled();
    expect(screen.getByTestId('pin-unlock-email-button')).toBeEnabled();
    await fireEvent.press(screen.getByLabelText('Dígito 4'));
    expect(screen.getByLabelText('0 de 4 dígitos ingresados')).toBeTruthy();
  });

  it('replaces the wrong PIN notice with the lock when the PIN gets locked', async () => {
    mockServices.current = fakeServices({
      unlockWithPin: jest.fn(async () => ({ kind: 'locked' as const, remainingMs: 30_000 })),
    });
    useAuthStore.setState({ status: 'locked', user: USER });
    await renderScreen(<PinUnlockScreen />);
    expect(screen.queryByTestId('pin-lock-notice')).toBeNull();
    for (const digit of '0000') {
      await fireEvent.press(screen.getByLabelText(`Dígito ${digit}`));
    }
    expect(screen.getByTestId('pin-lock-countdown')).toHaveTextContent(LOCK_TEXT);
    expect(screen.queryByTestId('pin-wrong-notice')).toBeNull();
    expect(useAuthStore.getState().status).toBe('locked');
  });

  it('changes the clock every second but not what the screen reader says', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    mockServices.current = lockedServices();
    useAuthStore.setState({ status: 'locked', user: USER });
    await renderScreen(<PinUnlockScreen />);
    await act(async () => {
      jest.advanceTimersByTime(10_000);
    });
    expect(screen.getByTestId('pin-lock-countdown')).toHaveTextContent(
      'Demasiados intentos. Espere 00:20 o entre con su correo.',
    );
    expect(screen.getByTestId('pin-lock-notice').props.accessibilityLabel).toBe(SPOKEN_TEXT);
  });

  it('announces that the PIN can be typed again, and enables the keys, when the lock ends', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    mockServices.current = lockedServices();
    useAuthStore.setState({ status: 'locked', user: USER });
    await renderScreen(<PinUnlockScreen />);
    await act(async () => {
      jest.advanceTimersByTime(30_000);
    });
    expect(screen.queryByTestId('pin-lock-notice')).toBeNull();
    expect(screen.getByTestId('pin-lock-ended-notice')).toHaveTextContent(
      'Ya puede ingresar su PIN de nuevo.',
    );
    expect(screen.getByTestId('pin-pad-digit-4')).toBeEnabled();
  });

  it('never shows nor says the digits typed, only how many', async () => {
    useAuthStore.setState({ status: 'locked', user: USER });
    await renderScreen(<PinUnlockScreen />);
    await fireEvent.press(screen.getByLabelText('Dígito 4'));
    await fireEvent.press(screen.getByLabelText('Dígito 8'));
    expect(screen.getByLabelText('2 de 4 dígitos ingresados')).toBeTruthy();
    expect(screen.queryByText('48')).toBeNull();
    expect(screen.queryByLabelText('48')).toBeNull();
  });
});

describe('ReauthBanner', () => {
  it('stays hidden while the sync is fine', async () => {
    await renderScreen(<ReauthBanner />);
    expect(
      screen.queryByText('Su sesión venció. Ingrese con su correo para continuar.'),
    ).toBeNull();
  });

  it('opens the login in reauthentication mode', async () => {
    useAuthStore.setState({ status: 'authenticated', syncStatus: 'reauth-required', user: USER });
    await renderScreen(<ReauthBanner />);
    expect(
      screen.getByText('Su sesión venció. Ingrese con su correo para continuar.'),
    ).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Iniciar sesión para sincronizar'));
    expect(useAuthStore.getState()).toMatchObject({
      status: 'unauthenticated',
      login: {},
    });
  });
});
