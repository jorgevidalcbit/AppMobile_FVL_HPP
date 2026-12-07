/**
 * Render tests of the sync notice: it appears for an error or a conflict, is announced as an alert,
 * can be dismissed, is not repeated for the same state and comes back for another one.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { fireEvent, render, screen } from '@testing-library/react-native';

import {
  DISMISS_LABEL,
  SYNC_NOTICE_MESSAGES,
} from '../../../../src/features/offline/presentation/offline-messages';
import { SyncNotice } from '../../../../src/features/offline/presentation/sync-notice';
import { alertsIn } from '../../../support/tree';

jest.setTimeout(20_000);

const ERROR_MESSAGE = SYNC_NOTICE_MESSAGES.error ?? '';
const CONFLICT_MESSAGE = SYNC_NOTICE_MESSAGES.conflict ?? '';

describe('SyncNotice', () => {
  it('has a message for each state that needs attention', () => {
    expect(ERROR_MESSAGE).not.toBe('');
    expect(CONFLICT_MESSAGE).not.toBe('');
  });

  it.each([null, 'saved', 'pending', 'synced'] as const)('shows nothing for %s', async (state) => {
    await render(<SyncNotice state={state} />);
    expect(screen.queryByTestId('sync-notice-root')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows the error notice announced as an alert', async () => {
    await render(<SyncNotice state="error" />);
    expect(screen.getByTestId('sync-notice-root')).toBeTruthy();
    expect(alertsIn(screen.getByTestId('sync-notice-root'))).not.toHaveLength(0);
    expect(screen.getByText(ERROR_MESSAGE)).toBeTruthy();
  });

  it('says that nothing was lost when there is a conflict', async () => {
    await render(<SyncNotice state="conflict" />);
    expect(screen.getByText(CONFLICT_MESSAGE)).toBeTruthy();
    expect(CONFLICT_MESSAGE).toContain('no se sobrescribió nada');
  });

  it('can be dismissed with its own button', async () => {
    await render(<SyncNotice state="error" />);
    expect(screen.getByLabelText(DISMISS_LABEL)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('sync-notice-dismiss-button'));
    expect(screen.queryByTestId('sync-notice-root')).toBeNull();
  });

  it('is not repeated for the same state once dismissed', async () => {
    const view = await render(<SyncNotice state="error" />);
    await fireEvent.press(screen.getByTestId('sync-notice-dismiss-button'));
    await view.rerender(<SyncNotice state="error" />);
    expect(screen.queryByTestId('sync-notice-root')).toBeNull();
  });

  it('comes back when the state changes to another one that needs attention', async () => {
    const view = await render(<SyncNotice state="error" />);
    await fireEvent.press(screen.getByTestId('sync-notice-dismiss-button'));
    await view.rerender(<SyncNotice state="conflict" />);
    expect(screen.getByText(CONFLICT_MESSAGE)).toBeTruthy();
  });

  it('comes back when the state recovers and fails again', async () => {
    const view = await render(<SyncNotice state="error" />);
    await fireEvent.press(screen.getByTestId('sync-notice-dismiss-button'));
    await view.rerender(<SyncNotice state="pending" />);
    expect(screen.queryByTestId('sync-notice-root')).toBeNull();
    await view.rerender(<SyncNotice state="error" />);
    expect(screen.getByText(ERROR_MESSAGE)).toBeTruthy();
  });

  it('disappears by itself when the state is solved', async () => {
    const view = await render(<SyncNotice state="error" />);
    await view.rerender(<SyncNotice state="synced" />);
    expect(screen.queryByTestId('sync-notice-root')).toBeNull();
  });
});
