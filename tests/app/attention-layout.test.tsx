/**
 * Route test of app/atencion/[id]/_layout.tsx: the persistent header P-00 above the screens of an
 * attention, outside the scrolling area; it survives the navigation between those screens and it
 * disappears when the attention is closed, which also tells the screens that the data is read
 * only (CA-E06.1, CA-E06.5). Since HU-10 the header shows the banner «Hemorragia masiva» when the
 * rules mark it and the HPP is confirmed. Since HU-13 the header button «Contactar Hospital Padrino» dials
 * from any screen of the attention and, when it cannot, says so under the header without blocking it.
 *
 * @author Jorge Vidal Orozco
 * @version 1.2.0
 */

import { act, fireEvent, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import type { ReactElement } from 'react';
import { Linking, Pressable, ScrollView, Text } from 'react-native';

import AttentionLayout from '../../app/atencion/[id]/_layout';
import type { HeaderFacts } from '../../src/features/atencion/application/header-facts';
import { useAttentionReadOnly } from '../../src/features/atencion';
import { useAuthStore } from '../../src/features/authentication/presentation/auth-store';
import type { SyncVisibleState } from '../../src/features/offline';
import { createOutboxStatusChannel } from '../../src/features/offline/application/outbox-status-channel';
import {
  closedAttention,
  HEADER_ATTENTION_ID,
  openAttention,
  startEvent,
} from '../support/header-fixtures';

const mockLoad = jest.fn<Promise<HeaderFacts | null>, [string]>();
const mockSyncState: { current: SyncVisibleState | null } = { current: 'saved' };
const mockChannel = createOutboxStatusChannel();
const mockMilestones = {
  check: {
    alert: null,
    preferences: { sound: false, vibration: false },
    clockChange: null,
  } as {
    alert: {
      milestone: { minute: number; intervention: string };
      skipped: [];
      live: boolean;
    } | null;
    preferences: { sound: boolean; vibration: boolean };
    clockChange: null;
  },
  stops: [] as string[],
};

// El mock de React Native da `fontScale: 2`, que activa el modo compacto de la cabecera; estas pruebas
// miran la cabecera completa, con texto normal.
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 360, height: 800, scale: 2, fontScale: 1 }),
}));

jest.mock('../../src/features/atencion/infrastructure/attention-services', () => ({
  getAttentionServices: () => ({
    loadHeaderFacts: (id: string) => mockLoad(id),
    // Cronómetro y avisos de hitos (HU-12): sin avisos y sin notificaciones del sistema.
    milestones: {
      start: async () => ({ notifications: 'granted', showNotificationsNotice: false }),
      check: async () => mockMilestones.check,
      stop: async (id: string) => {
        mockMilestones.stops.push(id);
      },
      preferences: async () => ({ sound: true, vibration: true }),
      savePreferences: async () => undefined,
      catalog: () => [],
    },
  }),
}));

jest.mock('../../src/features/offline/infrastructure/offline-services', () => ({
  getOfflineServices: () => ({
    currentStatus: mockChannel.current,
    subscribeStatus: mockChannel.subscribe,
    refreshStatus: async () => mockChannel.current(),
    syncStateOf: async () => mockSyncState.current,
    retryFailed: async () => 0,
  }),
}));

jest.setTimeout(30_000);

const ID = HEADER_ATTENTION_ID;
const OPEN_FACTS: HeaderFacts = {
  attention: openAttention(),
  events: [startEvent('LOW')],
  measurements: [],
  stage: null,
  confirmed: false,
  massive: false,
  confirmedAt: null,
  milestones: [],
};
const CLOSED_FACTS: HeaderFacts = {
  attention: closedAttention(),
  events: [startEvent('LOW')],
  measurements: [],
  stage: null,
  confirmed: false,
  massive: false,
  confirmedAt: null,
  milestones: [],
};

const Summary = (): ReactElement => {
  const readOnly = useAttentionReadOnly();
  return (
    <ScrollView testID="child-scroll">
      <Text>Resumen de la atención</Text>
      <Text testID="read-only-flag">{readOnly ? 'solo lectura' : 'editable'}</Text>
      <Pressable onPress={() => router.push(`/atencion/${ID}/detalle`)} testID="go-detail">
        <Text>Ir al detalle</Text>
      </Pressable>
    </ScrollView>
  );
};

const Detail = (): ReactElement => <Text>Detalle de la atención</Text>;

const routes = {
  'atencion/[id]/_layout': AttentionLayout,
  'atencion/[id]/index': Summary,
  'atencion/[id]/detalle': Detail,
};

const open = async () => {
  await renderRouter(routes, { initialUrl: `/atencion/${ID}` });
  await waitFor(() => expect(mockLoad).toHaveBeenCalled());
};

beforeEach(() => {
  mockLoad.mockReset();
  mockLoad.mockResolvedValue(OPEN_FACTS);
  mockSyncState.current = 'saved';
  mockMilestones.check = {
    alert: null,
    preferences: { sound: false, vibration: false },
    clockChange: null,
  };
  mockMilestones.stops = [];
  mockChannel.publish({ pending: 0, sending: 0, failed: 0, conflict: 0, isSyncing: false });
  useAuthStore.setState({ status: 'authenticated', syncStatus: 'sync-ok' });
});

describe('attention layout header', () => {
  it('shows the header with the level, the code and the sync state above the screen (CA-E06.1)', async () => {
    await open();
    expect(await screen.findByTestId('header-level')).toHaveTextContent(
      'Hospital de baja complejidad',
      { exact: false },
    );
    expect(screen.getByTestId('header-code')).toHaveTextContent('HPP-A000-0001', { exact: false });
    expect(screen.getByTestId('sync-state-badge-saved')).toBeTruthy();
    expect(screen.getByText('Resumen de la atención')).toBeTruthy();
  });

  it('shows the banner of massive hemorrhage when the rules mark it (HU-10, CA-10.6)', async () => {
    mockLoad.mockResolvedValue({ ...OPEN_FACTS, confirmed: true, massive: true });
    await open();
    expect(await screen.findByTestId('header-massive')).toHaveTextContent('Hemorragia masiva', {
      exact: false,
    });
  });

  it('shows no banner when the rules do not mark it', async () => {
    mockLoad.mockResolvedValue({ ...OPEN_FACTS, confirmed: true, massive: false });
    await open();
    await screen.findByTestId('attention-header');
    expect(screen.queryByTestId('header-massive')).toBeNull();
  });

  it('reads the attention that the route names', async () => {
    await open();
    expect(mockLoad).toHaveBeenCalledWith(ID);
  });

  it('draws the header outside the scrolling area, so no field is covered', async () => {
    await open();
    await screen.findByTestId('attention-header');
    expect(within(screen.getByTestId('child-scroll')).queryByTestId('attention-header')).toBeNull();
  });

  it('keeps the same header while moving between the screens of the attention', async () => {
    await open();
    await screen.findByTestId('attention-header');
    await fireEvent.press(screen.getByTestId('go-detail'));
    expect(await screen.findByText('Detalle de la atención')).toBeTruthy();
    expect(screen.getByTestId('attention-header')).toBeTruthy();
    expect(mockLoad).toHaveBeenCalledTimes(1);
  });

  it('shows the sync state that the offline feature reports', async () => {
    mockSyncState.current = 'pending';
    await open();
    expect(await screen.findByTestId('sync-state-badge-pending')).toBeTruthy();
    expect(screen.getByText('Pendiente de enviar')).toBeTruthy();
  });

  it('shows the pending state when the session asks to sign in again', async () => {
    useAuthStore.setState({ syncStatus: 'reauth-required' });
    mockSyncState.current = 'pending';
    await open();
    expect(await screen.findByTestId('sync-state-badge-pending')).toBeTruthy();
  });

  it('reads again when the outbox status changes, for the stopwatch and the data to stay current', async () => {
    await open();
    await screen.findByTestId('attention-header');
    expect(mockLoad).toHaveBeenCalledTimes(1);
    await act(async () => {
      mockChannel.publish({ pending: 1, sending: 0, failed: 0, conflict: 0, isSyncing: false });
    });
    await waitFor(() => expect(mockLoad).toHaveBeenCalledTimes(2));
  });
});

describe('attention layout with a closed attention (CA-E06.5)', () => {
  beforeEach(() => {
    mockLoad.mockResolvedValue(CLOSED_FACTS);
  });

  it('has no header, but the screen stays', async () => {
    await open();
    expect(await screen.findByText('Resumen de la atención')).toBeTruthy();
    await waitFor(() => expect(mockLoad).toHaveBeenCalled());
    expect(screen.queryByTestId('attention-header')).toBeNull();
    expect(screen.queryByTestId('header-level')).toBeNull();
  });

  it('tells the screens that the data is read only', async () => {
    await open();
    await waitFor(() =>
      expect(screen.getByTestId('read-only-flag')).toHaveTextContent('solo lectura', {
        exact: false,
      }),
    );
  });
});

describe('attention layout without a header to show', () => {
  it('shows the screen alone when the attention is not on the device', async () => {
    mockLoad.mockResolvedValue(null);
    await open();
    expect(await screen.findByText('Resumen de la atención')).toBeTruthy();
    expect(screen.queryByTestId('attention-header')).toBeNull();
    expect(screen.getByTestId('read-only-flag')).toHaveTextContent('editable', { exact: false });
  });

  it('shows the screen alone when the database cannot be read', async () => {
    mockLoad.mockRejectedValue(new Error('no abre'));
    await open();
    expect(await screen.findByText('Resumen de la atención')).toBeTruthy();
    expect(screen.queryByTestId('attention-header')).toBeNull();
  });

  it('waits for the sync state before showing the header, never showing a state it does not know', async () => {
    mockSyncState.current = null;
    await open();
    expect(await screen.findByText('Resumen de la atención')).toBeTruthy();
    expect(screen.queryByTestId('attention-header')).toBeNull();
  });

  it('is editable while the attention is open', async () => {
    await open();
    await screen.findByTestId('attention-header');
    expect(screen.getByTestId('read-only-flag')).toHaveTextContent('editable', { exact: false });
  });
});

describe('attention layout milestone alerts (HU-12)', () => {
  const CONFIRMED_FACTS: HeaderFacts = {
    ...OPEN_FACTS,
    confirmed: true,
    confirmedAt: OPEN_FACTS.attention.openedAt + 60_000,
    milestones: [{ minute: 5, label: 'diagnóstico' }],
  };

  it('shows the alert of the milestone under the header and keeps it while moving between screens', async () => {
    mockLoad.mockResolvedValue(CONFIRMED_FACTS);
    mockMilestones.check = {
      alert: { milestone: { minute: 5, intervention: 'diagnóstico' }, skipped: [], live: true },
      preferences: { sound: false, vibration: false },
      clockChange: null,
    };
    await open();
    expect(await screen.findByTestId('milestone-notice-text')).toHaveTextContent(
      'Minuto 5: diagnóstico.',
    );
    await fireEvent.press(screen.getByTestId('go-detail'));
    expect(await screen.findByText('Detalle de la atención')).toBeTruthy();
    expect(screen.getByTestId('milestone-notice-text')).toBeTruthy();
  });

  it('closes the alert with «Cerrar»', async () => {
    mockLoad.mockResolvedValue(CONFIRMED_FACTS);
    mockMilestones.check = {
      alert: { milestone: { minute: 5, intervention: 'diagnóstico' }, skipped: [], live: true },
      preferences: { sound: false, vibration: false },
      clockChange: null,
    };
    await open();
    await fireEvent.press(await screen.findByTestId('milestone-notice-close'));
    await waitFor(() => expect(screen.queryByTestId('milestone-notice')).toBeNull());
  });

  it('shows no alert while the HPP is not confirmed', async () => {
    await open();
    await screen.findByTestId('attention-header');
    expect(screen.queryByTestId('milestone-notices')).toBeNull();
  });

  it('cancels the notifications of a closed attention (CA-12.13)', async () => {
    mockLoad.mockResolvedValue({ ...CLOSED_FACTS, confirmed: true });
    await open();
    await waitFor(() => expect(mockMilestones.stops).toContain(ID));
  });
});

describe('button «Contactar Hospital Padrino» of the header (HU-13, CA-13.2 to CA-13.4)', () => {
  const original = process.env.EXPO_PUBLIC_PADRINO_PHONE;
  const CONFIRMED_FACTS: HeaderFacts = {
    ...OPEN_FACTS,
    confirmed: true,
    confirmedAt: OPEN_FACTS.attention.openedAt + 60_000,
  };

  beforeEach(() => {
    mockLoad.mockResolvedValue(CONFIRMED_FACTS);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    if (original === undefined) {
      delete process.env.EXPO_PUBLIC_PADRINO_PHONE;
    } else {
      process.env.EXPO_PUBLIC_PADRINO_PHONE = original;
    }
  });

  const pressContact = async (): Promise<void> => {
    await open();
    await fireEvent.press(await screen.findByTestId('header-action-contact-padrino'));
  };

  it('opens the dialer with the configured number and shows no notice (CA-13.2)', async () => {
    process.env.EXPO_PUBLIC_PADRINO_PHONE = '602 331 9090';
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await pressContact();
    await waitFor(() => expect(openURL).toHaveBeenCalledWith('tel:6023319090'));
    expect(screen.queryByTestId('padrino-call-notice')).toBeNull();
  });

  it('tells to look in the directory when there is no number, and the attention goes on (CA-13.3)', async () => {
    delete process.env.EXPO_PUBLIC_PADRINO_PHONE;
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await pressContact();
    expect(await screen.findByTestId('padrino-call-notice-text')).toHaveTextContent('directorio', {
      exact: false,
    });
    expect(openURL).not.toHaveBeenCalled();
    expect(screen.getByText('Resumen de la atención')).toBeTruthy();
  });

  it('shows the number to copy when the device cannot dial, and «Cerrar» hides it (CA-13.4)', async () => {
    process.env.EXPO_PUBLIC_PADRINO_PHONE = '602 331 9090';
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no dialer'));
    await pressContact();
    expect(await screen.findByTestId('padrino-call-number')).toHaveTextContent('602 331 9090');
    await fireEvent.press(screen.getByTestId('padrino-call-notice-close'));
    await waitFor(() => expect(screen.queryByTestId('padrino-call-notice')).toBeNull());
  });

  it('keeps the notice while moving between the screens of the attention', async () => {
    delete process.env.EXPO_PUBLIC_PADRINO_PHONE;
    await pressContact();
    await screen.findByTestId('padrino-call-notice');
    await fireEvent.press(screen.getByTestId('go-detail'));
    expect(await screen.findByText('Detalle de la atención')).toBeTruthy();
    expect(screen.getByTestId('padrino-call-notice')).toBeTruthy();
  });

  it('offers no button in a closed attention', async () => {
    mockLoad.mockResolvedValue({ ...CLOSED_FACTS, confirmed: true });
    await open();
    await waitFor(() => expect(mockMilestones.stops).toContain(ID));
    expect(screen.queryByTestId('header-action-contact-padrino')).toBeNull();
  });
});
