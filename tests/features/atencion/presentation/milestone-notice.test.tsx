/**
 * Render tests for the notices of the stopwatch under the header (HU-12, CA-12.5, CA-12.8, CA-12.9,
 * CA-12.11, CA-12.14): the alert of the milestone with the sentence MSG-14, the minutes it is
 * overdue when it arrives late, the warning that the notifications are not available and the note
 * about the clock, each one announced as an alert and dismissed with a «Cerrar» of at least 48 dp.
 * Nothing shows when there is nothing to say.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { fireEvent, render, screen } from '@testing-library/react-native';

import { MilestoneNotice } from '../../../../src/features/atencion/presentation/components/milestone-notice';
import type { MilestoneAlertsState } from '../../../../src/features/atencion/presentation/use-milestone-alerts';
import { minHeightOf } from '../../../support/tree';

jest.setTimeout(20_000);

const stateOf = (overrides: Partial<MilestoneAlertsState> = {}): MilestoneAlertsState => ({
  alert: null,
  notificationsNotice: false,
  clockNotice: false,
  dismissAlert: jest.fn(),
  dismissNotificationsNotice: jest.fn(),
  dismissClockNotice: jest.fn(),
  ...overrides,
});

const ALERT = { milestone: { minute: 10, intervention: 'manejo con medicamentos' } };

describe('MilestoneNotice', () => {
  it('shows nothing when there is nothing to say', async () => {
    await render(<MilestoneNotice state={stateOf()} />);
    expect(screen.queryByTestId('milestone-notices')).toBeNull();
  });

  it('shows the sentence MSG-14 of the milestone, in words (CA-12.9)', async () => {
    await render(<MilestoneNotice state={stateOf({ alert: { ...ALERT, overdueMinutes: 0 } })} />);
    expect(screen.getByTestId('milestone-notice-text')).toHaveTextContent(
      'Minuto 10: manejo con medicamentos.',
    );
    expect(screen.queryByTestId('milestone-notice-detail')).toBeNull();
  });

  it('is an assertive alert that a screen reader reads when it appears (CA-12.14)', async () => {
    await render(<MilestoneNotice state={stateOf({ alert: { ...ALERT, overdueMinutes: 0 } })} />);
    const text = screen.getByTestId('milestone-notice-text');
    expect(text.props.accessibilityRole).toBe('alert');
    expect(text.props.accessibilityLiveRegion).toBe('assertive');
  });

  it.each([
    [1, 'Venció hace 1 min.'],
    [3, 'Venció hace 3 min.'],
  ])('says how long ago a late milestone was due (%i min) (CA-12.5)', async (minutes, detail) => {
    await render(
      <MilestoneNotice state={stateOf({ alert: { ...ALERT, overdueMinutes: minutes } })} />,
    );
    expect(screen.getByTestId('milestone-notice-detail')).toHaveTextContent(detail);
  });

  it('dismisses the alert with a «Cerrar» of at least 48 dp', async () => {
    const state = stateOf({ alert: { ...ALERT, overdueMinutes: 0 } });
    await render(<MilestoneNotice state={state} />);
    const close = screen.getByTestId('milestone-notice-close');
    expect(close.props.accessibilityLabel).toBe('Cerrar');
    expect(minHeightOf(close)).toBeGreaterThanOrEqual(48);
    await fireEvent.press(close);
    expect(state.dismissAlert).toHaveBeenCalledTimes(1);
  });

  it('warns once that the notifications of the phone are not available (CA-12.8)', async () => {
    const state = stateOf({ notificationsNotice: true });
    await render(<MilestoneNotice state={state} />);
    expect(screen.getByTestId('milestone-notifications-notice-text')).toHaveTextContent(
      /notificaciones del teléfono no están disponibles/,
    );
    expect(screen.queryByTestId('milestone-notice')).toBeNull();
    await fireEvent.press(screen.getByTestId('milestone-notifications-notice-close'));
    expect(state.dismissNotificationsNotice).toHaveBeenCalledTimes(1);
  });

  it('says the clock of the phone was changed and that delivered alerts do not repeat (CA-12.11)', async () => {
    const state = stateOf({ clockNotice: true });
    await render(<MilestoneNotice state={state} />);
    expect(screen.getByTestId('milestone-clock-notice-text')).toHaveTextContent(
      /cambio en la hora del teléfono/,
    );
    await fireEvent.press(screen.getByTestId('milestone-clock-notice-close'));
    expect(state.dismissClockNotice).toHaveBeenCalledTimes(1);
  });

  it('can show the three at once, each with its own «Cerrar»', async () => {
    await render(
      <MilestoneNotice
        state={stateOf({
          alert: { ...ALERT, overdueMinutes: 2 },
          notificationsNotice: true,
          clockNotice: true,
        })}
      />,
    );
    for (const id of [
      'milestone-notice',
      'milestone-notifications-notice',
      'milestone-clock-notice',
    ]) {
      expect(screen.getByTestId(`${id}-close`)).toBeTruthy();
    }
  });
});
