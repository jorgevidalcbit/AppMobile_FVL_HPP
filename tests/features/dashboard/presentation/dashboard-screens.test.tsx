/**
 * Render tests for the main menu: home tab with the one-tap "Iniciar atención" button, the
 * "Próximamente" notice, the open attentions with «Continuar», bottom tabs and logout.
 *
 * @author Juan David Romero
 * @version 1.2.0
 */

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  DashboardTabs,
  GuideScreen,
  HomeScreen,
  InformationScreen,
  StartAttentionButton,
} from '../../../../src/features/dashboard';
import type { OpenAttentionSummary } from '../../../../src/features/atencion';
import type { AuthServices } from '../../../../src/features/authentication/infrastructure/auth-services';
import { useAuthStore } from '../../../../src/features/authentication/presentation/auth-store';
import { createOutboxStatusChannel } from '../../../../src/features/offline/application/outbox-status-channel';
import { fakeServices } from '../../../support/fake-services';
import { USER } from '../../../support/fakes';

const mockServices: { current: AuthServices } = { current: fakeServices() };

jest.mock('../../../../src/features/authentication/infrastructure/auth-services', () => ({
  getAuthServices: () => mockServices.current,
}));

const mockChannel = createOutboxStatusChannel();
const mockSyncState: { current: string } = { current: 'saved' };
const mockRetryFailed = jest.fn(async (_attentionId?: string) => 1);

jest.mock('../../../../src/features/offline/infrastructure/offline-services', () => ({
  getOfflineServices: () => ({
    currentStatus: mockChannel.current,
    subscribeStatus: mockChannel.subscribe,
    refreshStatus: async () => mockChannel.current(),
    retryFailed: (attentionId?: string) => mockRetryFailed(attentionId),
    takeRecoveryNotice: () => false,
    syncStateOf: async () => mockSyncState.current,
  }),
}));

const mockOpenAttentions: { current: readonly OpenAttentionSummary[] } = { current: [] };
const mockListOpen = jest.fn(
  async (_userId: string): Promise<readonly OpenAttentionSummary[]> => mockOpenAttentions.current,
);

jest.mock('../../../../src/features/atencion/infrastructure/attention-services', () => ({
  getAttentionServices: () => ({ listOpen: (userId: string) => mockListOpen(userId) }),
}));

jest.setTimeout(20_000);

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const renderScreen = (element: ReactElement) =>
  render(<SafeAreaProvider initialMetrics={METRICS}>{element}</SafeAreaProvider>);

beforeEach(() => {
  mockOpenAttentions.current = [];
  mockListOpen.mockClear();
  mockRetryFailed.mockClear();
  mockSyncState.current = 'saved';
  mockServices.current = fakeServices();
  mockChannel.publish({ pending: 0, sending: 0, failed: 0, conflict: 0, isSyncing: false });
  useAuthStore.setState({ status: 'authenticated', syncStatus: 'sync-ok', user: USER });
});

describe('HomeScreen', () => {
  it('shows the title, the emergency texts and both buttons', async () => {
    await renderScreen(<HomeScreen />);
    expect(screen.getByText('App HPP')).toBeTruthy();
    expect(screen.getByText('¿Necesita ayuda de emergencia?')).toBeTruthy();
    expect(screen.getByText('Solo oprime el botón rojo')).toBeTruthy();
    expect(screen.getByLabelText('Botón de emergencia')).toBeTruthy();
    expect(screen.getByLabelText('Iniciar atención')).toBeTruthy();
  });

  it('shows a brief "Próximamente" notice when pressing the emergency button', async () => {
    await renderScreen(<HomeScreen />);
    expect(screen.queryByText('Próximamente')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Botón de emergencia'));
    expect(screen.getByText('Próximamente')).toBeTruthy();
  });

  it('replaces the old "Nuevo paciente" button: the app keeps no patient entry', async () => {
    await renderScreen(<HomeScreen />);
    expect(screen.queryByLabelText('Nuevo paciente')).toBeNull();
    expect(screen.queryByText('Nuevo paciente')).toBeNull();
  });

  it('keeps "Iniciar atención" outside the scrolling area, so it is always visible (CA-E05.8)', async () => {
    useAuthStore.setState({ syncStatus: 'reauth-required' });
    mockChannel.publish({ pending: 3, sending: 0, failed: 1, conflict: 0, isSyncing: false });
    await renderScreen(<HomeScreen />);
    const button = screen.getByTestId('start-attention-button');
    expect(button).toBeTruthy();
    expect(
      within(screen.getByTestId('home-scroll')).queryByTestId('start-attention-button'),
    ).toBeNull();
  });

  it('does not show the "Próximamente" notice when it is the start button that gets the press', async () => {
    const onPress = jest.fn();
    await renderScreen(<StartAttentionButton onPress={onPress} />);
    await fireEvent.press(screen.getByLabelText('Iniciar atención'));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Próximamente')).toBeNull();
  });

  it('is announced as a button with its label', async () => {
    await renderScreen(<StartAttentionButton onPress={jest.fn()} />);
    const button = screen.getByTestId('start-attention-button');
    expect(button.props.accessibilityRole).toBe('button');
    expect(button.props.accessibilityLabel).toBe('Iniciar atención');
  });

  it('keeps nothing of the previous dashboard', async () => {
    await renderScreen(<HomeScreen />);
    expect(screen.queryByText(/^Hola/)).toBeNull();
    expect(screen.queryByText(USER.email)).toBeNull();
    expect(screen.queryByText('Historial de visitas')).toBeNull();
    expect(screen.queryByText('Terapias específicas')).toBeNull();
    expect(screen.queryByLabelText('Cerrar sesión')).toBeNull();
  });

  it('still shows the reauthentication notice when the session needs it', async () => {
    useAuthStore.setState({ syncStatus: 'reauth-required' });
    await renderScreen(<HomeScreen />);
    expect(
      screen.getByText('Su sesión venció. Ingrese con su correo para continuar.'),
    ).toBeTruthy();
  });
});

describe('HomeScreen · open attentions', () => {
  const ATTENTIONS: readonly OpenAttentionSummary[] = [
    {
      attentionId: 'a0000002-0000-4000-8000-000000000000',
      code: 'HPP-A000-0002',
      level: 'MEDIUM_HIGH',
      openedAt: Date.UTC(2026, 11, 4, 3, 15),
      openedOffsetMin: -300,
    },
    {
      attentionId: 'a0000001-0000-4000-8000-000000000000',
      code: 'HPP-A000-0001',
      level: 'LOW',
      openedAt: Date.UTC(2026, 11, 3, 15, 0),
      openedOffsetMin: -300,
    },
  ];

  it('shows only the main button when there is no open attention', async () => {
    await renderScreen(<HomeScreen />);
    await waitFor(() => expect(mockListOpen).toHaveBeenCalled());
    expect(screen.queryByTestId('home-open-attentions')).toBeNull();
    expect(screen.queryByText('Atenciones abiertas')).toBeNull();
    expect(screen.getByTestId('start-attention-button')).toBeTruthy();
  });

  it('reads the open attentions of the signed-in user', async () => {
    await renderScreen(<HomeScreen />);
    await waitFor(() => expect(mockListOpen).toHaveBeenCalledWith(USER.id));
  });

  it('lists each open attention with its code, level, start time and sync state', async () => {
    mockOpenAttentions.current = ATTENTIONS;
    mockSyncState.current = 'pending';
    await renderScreen(<HomeScreen />);
    expect(await screen.findByText('Atenciones abiertas')).toBeTruthy();
    const first = screen.getByTestId('home-open-attention-HPP-A000-0002');
    expect(within(first).getByText('HPP-A000-0002')).toBeTruthy();
    expect(within(first).getByText('Hospital de mediana / alta complejidad')).toBeTruthy();
    expect(within(first).getByText('Inicio 03/12/2026 22:15')).toBeTruthy();
    const second = screen.getByTestId('home-open-attention-HPP-A000-0001');
    expect(within(second).getByText('Hospital de baja complejidad')).toBeTruthy();
    expect(within(second).getByText('Inicio 03/12/2026 10:00')).toBeTruthy();
    expect(await within(first).findByText('Pendiente de enviar')).toBeTruthy();
  });

  it('keeps the newest attention first', async () => {
    mockOpenAttentions.current = ATTENTIONS;
    await renderScreen(<HomeScreen />);
    await screen.findByText('Atenciones abiertas');
    const codes = screen.getAllByText(/^HPP-A000-000\d$/).map((node) => node.props.children);
    expect(codes).toEqual(['HPP-A000-0002', 'HPP-A000-0001']);
  });

  it('offers «Continuar» on each one and keeps the main button outside the scroll', async () => {
    mockOpenAttentions.current = ATTENTIONS;
    await renderScreen(<HomeScreen />);
    await screen.findByText('Atenciones abiertas');
    expect(screen.getAllByLabelText('Continuar')).toHaveLength(2);
    expect(
      within(screen.getByTestId('home-scroll')).queryByTestId('start-attention-button'),
    ).toBeNull();
  });

  it('opens the attention that «Continuar» names', async () => {
    mockOpenAttentions.current = ATTENTIONS;
    const Attention = (): ReactElement => <></>;
    await renderRouter(
      {
        'dashboard/_layout': DashboardTabs,
        'dashboard/index': HomeScreen,
        'atencion/[id]/index': Attention,
      },
      { initialUrl: '/dashboard' },
    );
    await screen.findByText('Atenciones abiertas');
    await fireEvent.press(screen.getByTestId('home-continue-HPP-A000-0001'));
    expect(screen).toHavePathname('/atencion/a0000001-0000-4000-8000-000000000000');
  });

  it('retries the failed operations of that attention when its error state is pressed', async () => {
    mockOpenAttentions.current = ATTENTIONS;
    mockSyncState.current = 'error';
    await renderScreen(<HomeScreen />);
    const card = await screen.findByTestId('home-open-attention-HPP-A000-0002');
    await fireEvent.press(await within(card).findByTestId('sync-state-badge-error'));
    await waitFor(() =>
      expect(mockRetryFailed).toHaveBeenCalledWith('a0000002-0000-4000-8000-000000000000'),
    );
  });

  it('shows no data of the patient on the cards', async () => {
    mockOpenAttentions.current = ATTENTIONS;
    await renderScreen(<HomeScreen />);
    await screen.findByText('Atenciones abiertas');
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/nombre|documento|tel[eé]fono|paciente/i);
  });
});

describe('Guide and information tabs', () => {
  it('shows "Próximamente" in the guide', async () => {
    await renderScreen(<GuideScreen />);
    expect(screen.getByText('Guía')).toBeTruthy();
    expect(screen.getByText('Próximamente')).toBeTruthy();
  });

  it('signs out from the information tab with the existing logic', async () => {
    await renderScreen(<InformationScreen />);
    expect(screen.getByText('Próximamente')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Cerrar sesión'));
    await waitFor(() => expect(mockServices.current.signOut).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(useAuthStore.getState().status).toBe('unauthenticated'));
  });

  it('shows the application version, rules engine version and clinical rules version in the information tab', async () => {
    await renderScreen(<InformationScreen />);
    expect(screen.getByTestId('information-versions')).toBeTruthy();
    expect(screen.getByText('Versiones del sistema')).toBeTruthy();
    expect(screen.getByTestId('information-app-version')).toHaveTextContent('1.0.0');
    expect(screen.getByTestId('information-motor-version')).toHaveTextContent('1.0.0-borrador');
    expect(screen.getByTestId('information-rules-version')).toHaveTextContent(
      'HPP-PARAM-2026-12-03-borrador',
    );
  });
});

describe('DashboardTabs', () => {
  const routes = {
    'dashboard/_layout': DashboardTabs,
    'dashboard/index': HomeScreen,
    'dashboard/guia': GuideScreen,
    'dashboard/informacion': InformationScreen,
  };

  it('has the three tabs and opens home first', async () => {
    await renderRouter(routes, { initialUrl: '/dashboard' });
    for (const tab of ['Inicio', 'Guía', 'Información']) {
      expect(screen.getByLabelText(tab)).toBeTruthy();
    }
    expect(screen.getByText('App HPP')).toBeTruthy();
  });

  it('moves to the information tab and shows the logout there', async () => {
    await renderRouter(routes, { initialUrl: '/dashboard' });
    await fireEvent.press(screen.getByLabelText('Información'));
    expect(screen.getByLabelText('Cerrar sesión')).toBeTruthy();
    expect(screen).toHavePathname('/dashboard/informacion');
  });

  it('opens the complexity screen with one tap from home, with nothing in between', async () => {
    const NewAttention = (): ReactElement => <></>;
    await renderRouter({ ...routes, 'atencion/nueva': NewAttention }, { initialUrl: '/dashboard' });
    await fireEvent.press(screen.getByTestId('start-attention-button'));
    expect(screen).toHavePathname('/atencion/nueva');
  });
});
