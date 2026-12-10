/**
 * Route test of app/atencion/[id]/_layout.tsx: the persistent header P-00 above the screens of an
 * attention, outside the scrolling area; it survives the navigation between those screens and it
 * disappears when the attention is closed, which also tells the screens that the data is read
 * only (CA-E06.1, CA-E06.5).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { act, fireEvent, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import type { ReactElement } from 'react';
import { Pressable, ScrollView, Text } from 'react-native';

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
// El mock de React Native da `fontScale: 2`, que activa el modo compacto de la cabecera; estas pruebas
// miran la cabecera completa, con texto normal.
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 360, height: 800, scale: 2, fontScale: 1 }),
}));

jest.mock('../../src/features/atencion/infrastructure/attention-services', () => ({
  getAttentionServices: () => ({
    loadHeaderFacts: (id: string) => mockLoad(id),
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
};
const CLOSED_FACTS: HeaderFacts = {
  attention: closedAttention(),
  events: [startEvent('LOW')],
  measurements: [],
  stage: null,
  confirmed: false,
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

  it('shows no banner of massive hemorrhage in the header', async () => {
    mockLoad.mockResolvedValue({ ...OPEN_FACTS, confirmed: true });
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

  it('reads again when the outbox status changes, for the data to stay current', async () => {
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
