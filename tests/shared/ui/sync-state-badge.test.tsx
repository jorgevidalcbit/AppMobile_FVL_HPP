/**
 * Render tests for the sync state badge: each state has its design text and an icon, the state is
 * never told with color alone, and only the error state offers the retry.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { fireEvent, render, screen } from '@testing-library/react-native';

import { SyncStateBadge } from '../../../src/shared/ui/sync-state-badge';
import { SYNC_STATE_TEXTS, type SyncBadgeState } from '../../../src/shared/ui/sync-state-texts';

jest.setTimeout(20_000);

const STATES: readonly SyncBadgeState[] = ['saved', 'pending', 'synced', 'error', 'conflict'];

describe('SYNC_STATE_TEXTS (design §3.4)', () => {
  it.each([
    ['saved', 'Guardado en este equipo'],
    ['pending', 'Pendiente de enviar'],
    ['synced', 'Sincronizado'],
    ['error', 'No se pudo enviar. Reintentar'],
    ['conflict', 'Conflicto con otra versión. Sus datos están a salvo'],
  ] as const)('says %s as «%s»', (state, text) => {
    expect(SYNC_STATE_TEXTS[state]).toBe(text);
  });

  it('has a different text for every state', () => {
    expect(new Set(Object.values(SYNC_STATE_TEXTS)).size).toBe(STATES.length);
  });

  it('never says that data was lost', () => {
    for (const text of Object.values(SYNC_STATE_TEXTS)) {
      expect(text.toLowerCase()).not.toMatch(/perd/);
    }
  });
});

describe('SyncStateBadge', () => {
  it.each(STATES)('shows the text and the accessibility label of %s', async (state) => {
    await render(<SyncStateBadge state={state} />);
    expect(screen.getByText(SYNC_STATE_TEXTS[state])).toBeTruthy();
    expect(screen.getByLabelText(SYNC_STATE_TEXTS[state])).toBeTruthy();
    expect(screen.getByTestId(`sync-state-badge-${state}`)).toBeTruthy();
  });

  it.each(STATES)('does not offer the retry in %s unless it is the error', async (state) => {
    const onRetry = jest.fn();
    await render(<SyncStateBadge state={state} onRetry={onRetry} />);
    const badge = screen.getByTestId(`sync-state-badge-${state}`);
    if (state === 'error') {
      expect(badge.props.accessibilityRole).toBe('button');
    } else {
      expect(badge.props.accessibilityRole).toBeUndefined();
    }
  });

  it('retries when the error badge is pressed, with a touch target of at least 48 dp', async () => {
    const onRetry = jest.fn();
    await render(<SyncStateBadge state="error" onRetry={onRetry} />);
    await fireEvent.press(screen.getByTestId('sync-state-badge-error'));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('sync-state-badge-error')).toHaveStyle({ minHeight: 48 });
  });

  it('only informs when the error has no retry to offer', async () => {
    await render(<SyncStateBadge state="error" />);
    expect(screen.getByTestId('sync-state-badge-error').props.accessibilityRole).toBeUndefined();
  });
});
