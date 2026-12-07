/**
 * Render tests of the recovery notice (N-28): it appears once after a new local database was
 * created, can be dismissed, never blocks and stays out of the way when the database cannot be read.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { RECOVERY_NOTICE_MESSAGE } from '../../../../src/features/offline/presentation/offline-messages';
import { RecoveryNotice } from '../../../../src/features/offline/presentation/recovery-notice';
import { alertsIn } from '../../../support/tree';

const mockRefreshStatus = jest.fn(async (): Promise<void> => undefined);
const mockTakeRecoveryNotice = jest.fn((): boolean => false);

jest.mock('../../../../src/features/offline/infrastructure/offline-services', () => ({
  getOfflineServices: () => ({
    refreshStatus: () => mockRefreshStatus(),
    takeRecoveryNotice: () => mockTakeRecoveryNotice(),
  }),
}));

jest.setTimeout(20_000);

beforeEach(() => {
  mockRefreshStatus.mockReset();
  mockRefreshStatus.mockResolvedValue(undefined);
  mockTakeRecoveryNotice.mockReset();
  mockTakeRecoveryNotice.mockReturnValue(false);
});

describe('RecoveryNotice', () => {
  it('shows nothing when the database was not recreated', async () => {
    await render(<RecoveryNotice />);
    await waitFor(() => expect(mockTakeRecoveryNotice).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('recovery-notice-root')).toBeNull();
  });

  it('shows the N-28 notice when the database was recreated', async () => {
    mockTakeRecoveryNotice.mockReturnValue(true);
    await render(<RecoveryNotice />);
    expect(await screen.findByTestId('recovery-notice-root')).toBeTruthy();
    expect(screen.getByText(RECOVERY_NOTICE_MESSAGE)).toBeTruthy();
    expect(alertsIn(screen.getByTestId('recovery-notice-root'))).not.toHaveLength(0);
  });

  it('opens the database before consuming the flag', async () => {
    mockTakeRecoveryNotice.mockReturnValue(true);
    await render(<RecoveryNotice />);
    await screen.findByTestId('recovery-notice-root');
    const refreshOrder = mockRefreshStatus.mock.invocationCallOrder[0] ?? 0;
    const takeOrder = mockTakeRecoveryNotice.mock.invocationCallOrder[0] ?? 0;
    expect(refreshOrder).toBeLessThan(takeOrder);
  });

  it('consumes the flag even when counting fails, so the notice still appears', async () => {
    mockRefreshStatus.mockRejectedValue(new Error('database unavailable'));
    mockTakeRecoveryNotice.mockReturnValue(true);
    await render(<RecoveryNotice />);
    expect(await screen.findByTestId('recovery-notice-root')).toBeTruthy();
  });

  it('can be dismissed', async () => {
    mockTakeRecoveryNotice.mockReturnValue(true);
    await render(<RecoveryNotice />);
    await fireEvent.press(await screen.findByTestId('recovery-notice-dismiss-button'));
    expect(screen.queryByTestId('recovery-notice-root')).toBeNull();
  });

  it('reads the flag once per mount', async () => {
    mockTakeRecoveryNotice.mockReturnValueOnce(true).mockReturnValue(false);
    const view = await render(<RecoveryNotice />);
    await screen.findByTestId('recovery-notice-root');
    await view.rerender(<RecoveryNotice />);
    expect(mockTakeRecoveryNotice).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('recovery-notice-root')).toBeTruthy();
  });
});
