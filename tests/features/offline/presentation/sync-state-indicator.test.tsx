/**
 * Render tests of the per-attention sync indicator: label and testID per visible state, the
 * actions that make sense for each one, the retry (same key, then a pass) and the reading of the
 * state when the outbox status changes.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { createOutboxStatusChannel } from '../../../../src/features/offline/application/outbox-status-channel';
import {
  SYNC_VISIBLE_STATES,
  type SyncVisibleState,
} from '../../../../src/features/offline/domain/sync-state';
import {
  RETRY_LABEL,
  SYNC_NOW_LABEL,
  SYNC_STATE_LABELS,
} from '../../../../src/features/offline/presentation/offline-messages';
import {
  canSyncNow,
  SyncStateIndicator,
} from '../../../../src/features/offline/presentation/sync-state-indicator';

const mockChannel = createOutboxStatusChannel();
const mockState: { current: SyncVisibleState | null | Error } = { current: 'synced' };
const mockSyncStateOf = jest.fn(async (_attentionId: string, _requiresReauth: boolean) => {
  if (mockState.current instanceof Error) {
    throw mockState.current;
  }
  return mockState.current;
});
const mockRetryFailed = jest.fn(async (_attentionId?: string): Promise<number> => 1);

jest.mock('../../../../src/features/offline/infrastructure/offline-services', () => ({
  getOfflineServices: () => ({
    subscribeStatus: mockChannel.subscribe,
    syncStateOf: (attentionId: string, requiresReauth: boolean) =>
      mockSyncStateOf(attentionId, requiresReauth),
    retryFailed: (attentionId?: string) => mockRetryFailed(attentionId),
  }),
}));

jest.setTimeout(20_000);

beforeEach(() => {
  mockState.current = 'synced';
  mockSyncStateOf.mockClear();
  mockRetryFailed.mockClear();
  mockRetryFailed.mockResolvedValue(1);
});

describe('canSyncNow', () => {
  it('is offered while something is waiting or failed, never for synced or conflict', () => {
    expect(SYNC_VISIBLE_STATES.filter(canSyncNow)).toEqual(['saved', 'pending', 'error']);
  });
});

describe('SyncStateIndicator', () => {
  it.each(SYNC_VISIBLE_STATES)('shows the label and testID of the %s state', async (state) => {
    mockState.current = state;
    await render(<SyncStateIndicator attentionId="att-1" requiresReauth={false} />);
    expect(await screen.findByTestId(`sync-state-${state}`)).toBeTruthy();
    expect(screen.getByText(SYNC_STATE_LABELS[state])).toBeTruthy();
    expect(screen.getByLabelText(SYNC_STATE_LABELS[state])).toBeTruthy();
  });

  it('shows nothing while it has not read the state', async () => {
    mockState.current = null;
    await render(<SyncStateIndicator attentionId="att-1" requiresReauth={false} />);
    await waitFor(() => expect(mockSyncStateOf).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('sync-state-label')).toBeNull();
  });

  it('shows nothing when the local database cannot be read', async () => {
    mockState.current = new Error('database unavailable');
    await render(<SyncStateIndicator attentionId="att-1" requiresReauth={false} />);
    await waitFor(() => expect(mockSyncStateOf).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('sync-state-label')).toBeNull();
  });

  it('asks for the state of its attention and passes the reauth flag', async () => {
    mockState.current = 'pending';
    await render(<SyncStateIndicator attentionId="att-7" requiresReauth />);
    await screen.findByTestId('sync-state-pending');
    expect(mockSyncStateOf).toHaveBeenCalledWith('att-7', true);
  });

  it('reads the state again when the outbox status changes', async () => {
    mockState.current = 'pending';
    await render(<SyncStateIndicator attentionId="att-1" requiresReauth={false} />);
    await screen.findByTestId('sync-state-pending');
    mockState.current = 'synced';
    await act(async () => {
      mockChannel.publish({ pending: 0, sending: 0, failed: 0, conflict: 0, isSyncing: false });
    });
    expect(await screen.findByTestId('sync-state-synced')).toBeTruthy();
    expect(screen.queryByTestId('sync-state-pending')).toBeNull();
  });

  it('offers sync now for a pending attention', async () => {
    mockState.current = 'pending';
    const onSyncNow = jest.fn();
    await render(
      <SyncStateIndicator attentionId="att-1" requiresReauth={false} onSyncNow={onSyncNow} />,
    );
    await fireEvent.press(await screen.findByTestId('sync-state-sync-button'));
    expect(onSyncNow).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText(SYNC_NOW_LABEL)).toBeTruthy();
    expect(screen.queryByTestId('sync-state-retry-button')).toBeNull();
  });

  it('offers retry and the notice for an error, and retry asks for a pass afterwards', async () => {
    mockState.current = 'error';
    const onSyncNow = jest.fn();
    await render(
      <SyncStateIndicator attentionId="att-3" requiresReauth={false} onSyncNow={onSyncNow} />,
    );
    expect(await screen.findByTestId('sync-notice-root')).toBeTruthy();
    expect(screen.getByLabelText(RETRY_LABEL)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('sync-state-retry-button'));
    await waitFor(() => expect(onSyncNow).toHaveBeenCalledTimes(1));
    expect(mockRetryFailed).toHaveBeenCalledWith('att-3');
  });

  it('does not ask for a pass when the retry cannot be recorded', async () => {
    mockState.current = 'error';
    mockRetryFailed.mockRejectedValue(new Error('database unavailable'));
    const onSyncNow = jest.fn();
    await render(
      <SyncStateIndicator attentionId="att-3" requiresReauth={false} onSyncNow={onSyncNow} />,
    );
    await fireEvent.press(await screen.findByTestId('sync-state-retry-button'));
    await waitFor(() => expect(mockRetryFailed).toHaveBeenCalledTimes(1));
    expect(onSyncNow).not.toHaveBeenCalled();
  });

  it('only informs a conflict: no retry, no sync now and the notice says nothing was overwritten', async () => {
    mockState.current = 'conflict';
    await render(
      <SyncStateIndicator attentionId="att-1" requiresReauth={false} onSyncNow={jest.fn()} />,
    );
    expect(await screen.findByTestId('sync-state-conflict')).toBeTruthy();
    expect(screen.getByTestId('sync-notice-root')).toBeTruthy();
    expect(screen.queryByTestId('sync-state-retry-button')).toBeNull();
    expect(screen.queryByTestId('sync-state-sync-button')).toBeNull();
  });

  it.each(['saved', 'synced'] as const)('shows no notice for %s', async (state) => {
    mockState.current = state;
    await render(<SyncStateIndicator attentionId="att-1" requiresReauth={false} />);
    await screen.findByTestId(`sync-state-${state}`);
    expect(screen.queryByTestId('sync-notice-root')).toBeNull();
  });

  it('does not offer sync now without a handler', async () => {
    mockState.current = 'pending';
    await render(<SyncStateIndicator attentionId="att-1" requiresReauth={false} />);
    await screen.findByTestId('sync-state-pending');
    expect(screen.queryByTestId('sync-state-sync-button')).toBeNull();
  });
});
