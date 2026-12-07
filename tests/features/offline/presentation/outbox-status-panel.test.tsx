/**
 * Render tests for the outbox status panel (pending, failed and conflict counters, retry and sync
 * now) and the user-facing messages of the sync indicators.
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { createOutboxStatusChannel } from '../../../../src/features/offline/application/outbox-status-channel';
import {
  EMPTY_OUTBOX_STATUS,
  type OutboxStatus,
} from '../../../../src/features/offline/domain/outbox-entry';
import {
  conflictChangesMessage,
  failedChangesMessage,
  pendingChangesMessage,
  RETRY_LABEL,
  SYNC_NOW_LABEL,
  syncingChangesMessage,
} from '../../../../src/features/offline/presentation/offline-messages';
import { OutboxStatusPanel } from '../../../../src/features/offline/presentation/outbox-status-panel';

const mockChannel = createOutboxStatusChannel();
const mockCounts: { current: OutboxStatus | Error } = { current: EMPTY_OUTBOX_STATUS };
const mockRetryFailed = jest.fn(async (): Promise<number> => 0);

jest.mock('../../../../src/features/offline/infrastructure/offline-services', () => ({
  getOfflineServices: () => ({
    currentStatus: mockChannel.current,
    subscribeStatus: mockChannel.subscribe,
    refreshStatus: async () => {
      if (mockCounts.current instanceof Error) {
        throw mockCounts.current;
      }
      mockChannel.publish(mockCounts.current);
      return mockCounts.current;
    },
    retryFailed: (...args: []) => mockRetryFailed(...args),
    takeRecoveryNotice: () => false,
  }),
}));

jest.setTimeout(20_000);

const status = (overrides: Partial<OutboxStatus>): OutboxStatus => ({
  ...EMPTY_OUTBOX_STATUS,
  ...overrides,
});

beforeEach(() => {
  mockChannel.publish(EMPTY_OUTBOX_STATUS);
  mockCounts.current = EMPTY_OUTBOX_STATUS;
  mockRetryFailed.mockClear();
  mockRetryFailed.mockResolvedValue(0);
});

describe('OutboxStatusPanel', () => {
  it('shows nothing when everything is synced', async () => {
    await render(<OutboxStatusPanel />);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByTestId('outbox-panel-root')).toBeNull();
  });

  it('counts on mount and shows pending and failed changes', async () => {
    mockCounts.current = status({ pending: 3, failed: 1 });
    await render(<OutboxStatusPanel />);
    expect(await screen.findByText(pendingChangesMessage(3))).toBeTruthy();
    expect(screen.getByText(failedChangesMessage(1))).toBeTruthy();
  });

  it('counts sending changes as waiting', async () => {
    mockCounts.current = status({ pending: 1, sending: 1 });
    await render(<OutboxStatusPanel />);
    expect(await screen.findByText(pendingChangesMessage(2))).toBeTruthy();
  });

  it('follows the channel while a cycle is running', async () => {
    mockCounts.current = status({ pending: 2 });
    await render(<OutboxStatusPanel />);
    await act(async () => {
      mockChannel.publish(status({ pending: 1, sending: 1, isSyncing: true }));
    });
    expect(screen.getByText(syncingChangesMessage(2))).toBeTruthy();
    await act(async () => {
      mockChannel.publish(status({ failed: 2 }));
    });
    expect(screen.queryByText(syncingChangesMessage(2))).toBeNull();
    expect(screen.getByText(failedChangesMessage(2))).toBeTruthy();
  });

  it('informs about a conflict without offering to retry it', async () => {
    mockCounts.current = status({ conflict: 1 });
    await render(<OutboxStatusPanel onSyncNow={jest.fn()} />);
    expect(await screen.findByText(conflictChangesMessage(1))).toBeTruthy();
    expect(screen.queryByTestId('outbox-panel-retry-button')).toBeNull();
    expect(screen.queryByTestId('outbox-panel-sync-button')).toBeNull();
  });

  it('shows the conflict together with what is still waiting', async () => {
    mockCounts.current = status({ pending: 1, conflict: 2 });
    await render(<OutboxStatusPanel onSyncNow={jest.fn()} />);
    expect(await screen.findByText(pendingChangesMessage(1))).toBeTruthy();
    expect(screen.getByText(conflictChangesMessage(2))).toBeTruthy();
  });

  it('retries what failed and then asks for a pass', async () => {
    mockCounts.current = status({ failed: 1 });
    mockRetryFailed.mockResolvedValue(1);
    const onSyncNow = jest.fn();
    await render(<OutboxStatusPanel onSyncNow={onSyncNow} />);
    await fireEvent.press(await screen.findByTestId('outbox-panel-retry-button'));
    await waitFor(() => expect(onSyncNow).toHaveBeenCalledTimes(1));
    expect(mockRetryFailed).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText(RETRY_LABEL)).toBeTruthy();
  });

  it('does not ask for a pass when retrying fails', async () => {
    mockCounts.current = status({ failed: 1 });
    mockRetryFailed.mockRejectedValue(new Error('database unavailable'));
    const onSyncNow = jest.fn();
    await render(<OutboxStatusPanel onSyncNow={onSyncNow} />);
    await fireEvent.press(await screen.findByTestId('outbox-panel-retry-button'));
    await waitFor(() => expect(mockRetryFailed).toHaveBeenCalledTimes(1));
    expect(onSyncNow).not.toHaveBeenCalled();
  });

  it('offers to sync now only while something waits and nothing is running', async () => {
    mockCounts.current = status({ pending: 1 });
    const onSyncNow = jest.fn();
    await render(<OutboxStatusPanel onSyncNow={onSyncNow} />);
    await fireEvent.press(await screen.findByTestId('outbox-panel-sync-button'));
    expect(onSyncNow).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText(SYNC_NOW_LABEL)).toBeTruthy();
    await act(async () => {
      mockChannel.publish(status({ sending: 1, isSyncing: true }));
    });
    expect(screen.queryByTestId('outbox-panel-sync-button')).toBeNull();
  });

  it('does not offer to sync now without a handler', async () => {
    mockCounts.current = status({ pending: 1 });
    await render(<OutboxStatusPanel />);
    await screen.findByText(pendingChangesMessage(1));
    expect(screen.queryByTestId('outbox-panel-sync-button')).toBeNull();
  });

  it('stays hidden when the local database cannot be read', async () => {
    mockCounts.current = new Error('database unavailable');
    await render(<OutboxStatusPanel />);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('offline messages', () => {
  it('uses singular and plural', () => {
    expect(pendingChangesMessage(1)).toBe('Tienes 1 cambio pendiente por sincronizar.');
    expect(pendingChangesMessage(4)).toBe('Tienes 4 cambios pendientes por sincronizar.');
    expect(syncingChangesMessage(1)).toBe('Sincronizando 1 cambio…');
    expect(failedChangesMessage(1)).toBe('1 cambio no se pudo enviar.');
    expect(failedChangesMessage(3)).toBe('3 cambios no se pudieron enviar.');
    expect(conflictChangesMessage(1)).toContain('1 atención tiene un conflicto');
    expect(conflictChangesMessage(2)).toContain('2 atenciones tienen un conflicto');
  });

  it('tells the user the data is still on the device when there is a conflict', () => {
    expect(conflictChangesMessage(1)).toContain('siguen guardados en este dispositivo');
  });
});
