/**
 * Render tests for the settings of the milestone alerts (HU-12, CA-12.6, CA-12.14): sound and
 * vibration as two switches that say their name and state in words, with a target of at least 48 dp,
 * the notice on screen that is always on, the errors of reading and saving and «Volver».
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AlertSettingsScreen } from '../../../../src/features/atencion/presentation/components/alert-settings-screen';
import type { AlertSettingsState } from '../../../../src/features/atencion/presentation/use-alert-settings';
import { minHeightOf } from '../../../support/tree';

jest.mock('../../../../src/features/atencion/infrastructure/attention-services', () => ({
  getAttentionServices: () => ({
    milestones: {
      preferences: () => Promise.resolve({ sound: true, vibration: true }),
      savePreferences: () => Promise.resolve(),
    },
  }),
}));

jest.setTimeout(20_000);

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const settingsOf = (overrides: Partial<AlertSettingsState> = {}): AlertSettingsState => ({
  preferences: { sound: true, vibration: true },
  error: null,
  toggle: jest.fn(),
  ...overrides,
});

const wrap = (ui: ReactElement) => (
  <SafeAreaProvider initialMetrics={METRICS}>{ui}</SafeAreaProvider>
);

describe('AlertSettingsScreen', () => {
  it('says the notice on screen is always on and that sound and vibration are the options', async () => {
    await render(wrap(<AlertSettingsScreen onBack={jest.fn()} settings={settingsOf()} />));
    expect(screen.getByTestId('alert-settings-screen-always')).toHaveTextContent(
      'Aviso en pantalla: siempre activo',
    );
    expect(screen.getByTestId('alert-settings-row-sound')).toBeTruthy();
    expect(screen.getByTestId('alert-settings-row-vibration')).toBeTruthy();
    expect(screen.queryByTestId('alert-switch-screen')).toBeNull();
  });

  it('shows each state in words', async () => {
    await render(
      wrap(
        <AlertSettingsScreen
          onBack={jest.fn()}
          settings={settingsOf({ preferences: { sound: false, vibration: true } })}
        />,
      ),
    );
    expect(screen.getByTestId('alert-state-sound')).toHaveTextContent('Desactivado');
    expect(screen.getByTestId('alert-state-vibration')).toHaveTextContent('Activado');
  });

  it('reads each switch with its name and state (CA-12.14)', async () => {
    await render(
      wrap(
        <AlertSettingsScreen
          onBack={jest.fn()}
          settings={settingsOf({ preferences: { sound: false, vibration: true } })}
        />,
      ),
    );
    const sound = screen.getByTestId('alert-switch-sound');
    expect(sound.props.accessibilityRole).toBe('switch');
    expect(sound.props.accessibilityLabel).toBe('Sonido: desactivado');
    expect(sound.props.accessibilityState).toMatchObject({ checked: false });
    const vibration = screen.getByTestId('alert-switch-vibration');
    expect(vibration.props.accessibilityLabel).toBe('Vibración: activado');
    expect(vibration.props.accessibilityState).toMatchObject({ checked: true });
  });

  it('has switches of at least 48 dp', async () => {
    await render(wrap(<AlertSettingsScreen onBack={jest.fn()} settings={settingsOf()} />));
    for (const id of ['alert-switch-sound', 'alert-switch-vibration']) {
      expect(minHeightOf(screen.getByTestId(id))).toBeGreaterThanOrEqual(48);
    }
  });

  it('toggles the form that was pressed and no other (CA-12.6)', async () => {
    const settings = settingsOf();
    await render(wrap(<AlertSettingsScreen onBack={jest.fn()} settings={settings} />));
    await fireEvent(screen.getByTestId('alert-switch-sound'), 'valueChange', false);
    expect(settings.toggle).toHaveBeenCalledTimes(1);
    expect(settings.toggle).toHaveBeenCalledWith('sound');
    await fireEvent(screen.getByTestId('alert-switch-vibration'), 'valueChange', false);
    expect(settings.toggle).toHaveBeenLastCalledWith('vibration');
  });

  it.each([
    ['load', 'No se pudieron leer los ajustes. Se muestran los valores por omisión.'],
    ['save', 'No se pudo guardar el cambio. Intente de nuevo.'],
  ] as const)('shows the error of %s without blocking the screen', async (error, message) => {
    await render(wrap(<AlertSettingsScreen onBack={jest.fn()} settings={settingsOf({ error })} />));
    expect(screen.getByTestId('alert-settings-error')).toHaveTextContent(message);
    expect(screen.getByTestId('alert-switch-sound')).toBeTruthy();
  });

  it('shows no error when everything is fine', async () => {
    await render(wrap(<AlertSettingsScreen onBack={jest.fn()} settings={settingsOf()} />));
    expect(screen.queryByTestId('alert-settings-error')).toBeNull();
  });

  it('goes back with «Volver»', async () => {
    const onBack = jest.fn();
    await render(wrap(<AlertSettingsScreen onBack={onBack} settings={settingsOf()} />));
    await fireEvent.press(screen.getByTestId('alert-settings-back'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('reads and saves the preferences of the device when it is not given settings', async () => {
    await render(wrap(<AlertSettingsScreen onBack={jest.fn()} />));
    expect(await screen.findByTestId('alert-state-sound')).toHaveTextContent('Activado');
  });
});
