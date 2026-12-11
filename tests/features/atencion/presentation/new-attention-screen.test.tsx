/**
 * Render tests for P-01 «Nivel de complejidad»: the level comes first with nothing preselected,
 * MSG-01 without a level and nothing created, the visit date and time are read-only, the button
 * is disabled while saving, a failed save keeps the choice and there is no field of identity
 * (CA-01.1, CA-01.2, CA-01.8, CA-01.9, CA-01.7).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { createAppError } from '../../../../src/core/errors/app-error';
import type { StartAttentionResult } from '../../../../src/features/atencion/application/attention-service';
import { NewAttentionScreen } from '../../../../src/features/atencion/presentation/components/new-attention-screen';
import { useAttentionStore } from '../../../../src/features/atencion/presentation/attention-store';
import { alertsIn } from '../../../support/tree';

type StartInput = { readonly level: unknown; readonly userId: string };

const mockStart = jest.fn<Promise<StartAttentionResult>, [StartInput, (() => void)?]>();

jest.mock('../../../../src/features/atencion/infrastructure/attention-services', () => ({
  getAttentionServices: () => ({
    start: (input: StartInput, afterSave?: () => void) => mockStart(input, afterSave),
  }),
}));

jest.setTimeout(30_000);

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const CLOCK = { now: () => Date.UTC(2026, 11, 4, 3, 15), offsetMinutes: () => -300 };
const STARTED: StartAttentionResult = { ok: true, attentionId: 'a-1', code: 'HPP-0000-0001' };

type Overrides = Partial<Parameters<typeof NewAttentionScreen>[0]>;

const renderScreen = async (overrides: Overrides = {}) => {
  const props = {
    userId: 'user-1',
    onStarted: jest.fn(),
    onCancel: jest.fn(),
    requestSync: jest.fn(),
    clock: CLOCK,
    ...overrides,
  };
  const element: ReactElement = (
    <SafeAreaProvider initialMetrics={METRICS}>
      <NewAttentionScreen {...props} />
    </SafeAreaProvider>
  );
  await render(element);
  return props;
};

beforeEach(() => {
  mockStart.mockReset();
  mockStart.mockResolvedValue(STARTED);
  useAttentionStore.setState({ currentAttentionId: null, listVersion: 0 });
});

describe('P-01 · what it shows', () => {
  it('asks for the level first, with two buttons and nothing preselected (CA-01.1)', async () => {
    await renderScreen();
    expect(screen.getByRole('header', { name: 'Inicio de la atención' })).toBeTruthy();
    expect(
      screen.getByText(
        'Seleccione el nivel de complejidad para cargar la ruta clínica y las intervenciones habilitadas',
      ),
    ).toBeTruthy();
    for (const id of ['level-low', 'level-medium-high']) {
      expect(screen.getByTestId(id).props.accessibilityState).toMatchObject({ checked: false });
    }
  });

  it('shows the date and time of the visit as a read-only label (P01-S01)', async () => {
    await renderScreen();
    expect(screen.getByTestId('visit-date-time-value')).toHaveTextContent('03/12/2026 22:15');
    expect(screen.getByTestId('visit-date-time').props.accessibilityLabel).toBe(
      'Fecha y hora de la visita: 03/12/2026 22:15',
    );
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('keeps the date and time current while the screen is open', async () => {
    jest.useFakeTimers();
    try {
      let now = Date.UTC(2026, 11, 4, 3, 15);
      await renderScreen({ clock: { now: () => now, offsetMinutes: () => -300 } });
      now += 20 * 60_000;
      await act(async () => {
        jest.advanceTimersByTime(15_000);
      });
      expect(screen.getByTestId('visit-date-time-value')).toHaveTextContent('03/12/2026 22:35');
    } finally {
      jest.useRealTimers();
    }
  });

  it('has the start button, without a message, enabled', async () => {
    await renderScreen();
    expect(screen.getByTestId('new-attention-submit')).toBeEnabled();
    expect(screen.getByLabelText('Iniciar atención')).toBeTruthy();
    expect(screen.queryByTestId('level-error')).toBeNull();
  });

  it('keeps the start button outside the scrolling area, so it is always visible', async () => {
    await renderScreen();
    expect(
      within(screen.getByTestId('new-attention-screen')).getByTestId('new-attention-submit'),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId('new-attention-scroll')).queryByTestId('new-attention-submit'),
    ).toBeNull();
  });
});

describe('P-01 · no field of identity (CA-01.9)', () => {
  it('has no text input at all', async () => {
    await renderScreen();
    expect(JSON.stringify(screen.toJSON())).not.toContain('"type":"TextInput"');
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('does not ask for the name, document or contact of the patient', async () => {
    await renderScreen();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(
      /nombre|documento|c[eé]dula|tel[eé]fono|celular|correo|paciente/i,
    );
  });
});

describe('P-01 · without a level (CA-01.2)', () => {
  it('shows MSG-01 and creates nothing', async () => {
    const props = await renderScreen();
    await fireEvent.press(screen.getByTestId('new-attention-submit'));
    expect(
      within(screen.getByTestId('level-error')).getByText(
        'Seleccione el nivel de complejidad del hospital para continuar.',
      ),
    ).toBeTruthy();
    expect(mockStart).not.toHaveBeenCalled();
    expect(props.onStarted).not.toHaveBeenCalled();
    expect(props.requestSync).not.toHaveBeenCalled();
  });

  it('announces MSG-01 as an alert when it appears (CA-01.8)', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByTestId('new-attention-submit'));
    const message = screen.getByTestId('level-error');
    expect(alertsIn(message)).not.toHaveLength(0);
  });

  it('shows MSG-01 again on each press, and still creates nothing', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByTestId('new-attention-submit'));
    await fireEvent.press(screen.getByTestId('new-attention-submit'));
    expect(screen.getAllByTestId('level-error')).toHaveLength(1);
    expect(mockStart).not.toHaveBeenCalled();
  });

  it('hides MSG-01 once a level is chosen', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByTestId('new-attention-submit'));
    await fireEvent.press(screen.getByTestId('level-low'));
    expect(screen.queryByTestId('level-error')).toBeNull();
  });

  it('shows MSG-01 if the service itself answers NIVEL_REQUERIDO', async () => {
    mockStart.mockResolvedValue({ ok: false, error: 'NIVEL_REQUERIDO' });
    const props = await renderScreen();
    await fireEvent.press(screen.getByTestId('level-low'));
    await fireEvent.press(screen.getByTestId('new-attention-submit'));
    expect(await screen.findByTestId('level-error')).toBeTruthy();
    expect(props.onStarted).not.toHaveBeenCalled();
  });
});

describe('P-01 · with a level', () => {
  it.each([
    ['level-low', 'LOW'],
    ['level-medium-high', 'MEDIUM_HIGH'],
  ] as const)('starts the attention with %s', async (id, level) => {
    const props = await renderScreen();
    await fireEvent.press(screen.getByTestId(id));
    expect(screen.getByTestId(id).props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(screen.getByTestId('new-attention-submit'));
    await waitFor(() => expect(props.onStarted).toHaveBeenCalledWith('a-1'));
    expect(mockStart).toHaveBeenCalledTimes(1);
    expect(mockStart.mock.calls[0]?.[0]).toEqual({ level, userId: 'user-1' });
  });

  it('checks only the chosen button and changes it when another is chosen', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByTestId('level-low'));
    await fireEvent.press(screen.getByTestId('level-medium-high'));
    expect(screen.getByTestId('level-low').props.accessibilityState).toMatchObject({
      checked: false,
    });
    expect(screen.getByTestId('level-medium-high').props.accessibilityState).toMatchObject({
      checked: true,
    });
  });

  it('asks for the sync pass only after the save, through the service', async () => {
    const props = await renderScreen();
    mockStart.mockImplementation(async (_input, afterSave) => {
      expect(props.requestSync).not.toHaveBeenCalled();
      afterSave?.();
      return STARTED;
    });
    await fireEvent.press(screen.getByTestId('level-low'));
    await fireEvent.press(screen.getByTestId('new-attention-submit'));
    await waitFor(() => expect(props.onStarted).toHaveBeenCalled());
    expect(props.requestSync).toHaveBeenCalledTimes(1);
  });

  it('tells the home screen that its list of attentions changed', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByTestId('level-low'));
    await fireEvent.press(screen.getByTestId('new-attention-submit'));
    await waitFor(() => expect(useAttentionStore.getState().listVersion).toBe(1));
  });

  it('passes an empty user when the session has none: the service refuses and nothing is created', async () => {
    mockStart.mockRejectedValue(createAppError('invalid-input', 'no user'));
    await renderScreen({ userId: null });
    await fireEvent.press(screen.getByTestId('level-low'));
    await fireEvent.press(screen.getByTestId('new-attention-submit'));
    await screen.findByTestId('status-notice');
    expect(mockStart.mock.calls[0]?.[0]).toEqual({ level: 'LOW', userId: '' });
  });
});

describe('P-01 · while saving', () => {
  it('disables the button, says it is saving and ignores a second tap', async () => {
    let finish: (result: StartAttentionResult) => void = () => undefined;
    mockStart.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const props = await renderScreen();
    await fireEvent.press(screen.getByTestId('level-low'));
    await fireEvent.press(screen.getByTestId('new-attention-submit'));
    await waitFor(() => expect(screen.getByTestId('new-attention-submit')).toBeDisabled());
    expect(screen.getByLabelText('Guardando…')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('new-attention-submit'));
    await fireEvent.press(screen.getByTestId('new-attention-submit'));
    expect(mockStart).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('new-attention-cancel')).toBeDisabled();
    await act(async () => {
      finish(STARTED);
    });
    await waitFor(() => expect(props.onStarted).toHaveBeenCalledTimes(1));
  });
});

describe('P-01 · a failed save', () => {
  it('shows the message with a retry, keeps the choice and creates no navigation', async () => {
    mockStart.mockRejectedValueOnce(createAppError('storage', 'x'));
    const props = await renderScreen();
    await fireEvent.press(screen.getByTestId('level-medium-high'));
    await fireEvent.press(screen.getByTestId('new-attention-submit'));
    const notice = await screen.findByTestId('status-notice');
    expect(within(notice).getByText(/No se pudo guardar/)).toBeTruthy();
    expect(screen.getByTestId('level-medium-high').props.accessibilityState).toMatchObject({
      checked: true,
    });
    expect(props.onStarted).not.toHaveBeenCalled();
    expect(screen.getByTestId('new-attention-submit')).toBeEnabled();
  });

  it('tells a full disk apart', async () => {
    mockStart.mockRejectedValueOnce(createAppError('storage-full', 'x'));
    await renderScreen();
    await fireEvent.press(screen.getByTestId('level-low'));
    await fireEvent.press(screen.getByTestId('new-attention-submit'));
    expect(await screen.findByText(/No hay espacio suficiente para guardar/)).toBeTruthy();
  });

  it('retries with the same level and goes on when it works', async () => {
    mockStart.mockRejectedValueOnce(createAppError('storage', 'x'));
    const props = await renderScreen();
    await fireEvent.press(screen.getByTestId('level-low'));
    await fireEvent.press(screen.getByTestId('new-attention-submit'));
    await fireEvent.press(await screen.findByLabelText('Reintentar'));
    await waitFor(() => expect(props.onStarted).toHaveBeenCalledWith('a-1'));
    expect(mockStart).toHaveBeenCalledTimes(2);
    expect(mockStart.mock.calls[1]?.[0]).toEqual({ level: 'LOW', userId: 'user-1' });
  });

  it('removes the message when another level is chosen', async () => {
    mockStart.mockRejectedValueOnce(createAppError('storage', 'x'));
    await renderScreen();
    await fireEvent.press(screen.getByTestId('level-low'));
    await fireEvent.press(screen.getByTestId('new-attention-submit'));
    await screen.findByTestId('status-notice');
    await fireEvent.press(screen.getByTestId('level-medium-high'));
    expect(screen.queryByTestId('status-notice')).toBeNull();
  });
});

describe('P-01 · leaving', () => {
  it('goes back without creating anything', async () => {
    const props = await renderScreen();
    await fireEvent.press(screen.getByTestId('new-attention-cancel'));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(mockStart).not.toHaveBeenCalled();
  });
});
