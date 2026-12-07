/**
 * Tests for the hook that runs the milestone alerts of an attention (HU-12, CA-12.2, CA-12.5,
 * CA-12.6, CA-12.8, CA-12.9, CA-12.11, CA-12.13): it starts once when the stopwatch runs, shows the
 * milestone that is due, vibrates and plays only for a live alert and only for the forms that are on,
 * says how late a late alert is, warns about the notifications and the clock, stops when the
 * attention is closed and never fails the screen.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { act, renderHook, waitFor } from '@testing-library/react-native';

import type {
  CheckResult,
  MilestoneService,
  StartResult,
} from '../../../../src/features/atencion/application/milestone-service';
import { useMilestoneAlerts } from '../../../../src/features/atencion/presentation/use-milestone-alerts';
import { createFakeEffects } from '../../../support/milestone-fakes';

jest.mock('../../../../src/features/atencion/infrastructure/attention-services', () => ({
  getAttentionServices: () => {
    throw new Error('these tests inject the service');
  },
}));

jest.setTimeout(20_000);

const ATTENTION = 'a-1';
const STARTED_AT = 5_000_000;
const MINUTE = 60_000;
const BOTH = { sound: true, vibration: true };
const NO_ALERT: CheckResult = { alert: null, preferences: BOTH, clockChange: null };
const STARTED: StartResult = { notifications: 'granted', showNotificationsNotice: false };
const MILESTONE_10 = { minute: 10, intervention: 'manejo con medicamentos' };

type Service = Pick<MilestoneService, 'start' | 'check' | 'stop'>;

const serviceOf = (check: CheckResult = NO_ALERT, start: StartResult = STARTED) => {
  const service = {
    start: jest.fn<ReturnType<Service['start']>, Parameters<Service['start']>>(async () => start),
    check: jest.fn<ReturnType<Service['check']>, Parameters<Service['check']>>(async () => check),
    stop: jest.fn<ReturnType<Service['stop']>, Parameters<Service['stop']>>(async () => undefined),
  };
  return service;
};

const run = (
  service: Service,
  effects = createFakeEffects(),
  input: { startedAt?: number | null; closed?: boolean; now?: () => number } = {},
) =>
  renderHook(() =>
    useMilestoneAlerts({
      attentionId: ATTENTION,
      startedAt: input.startedAt === undefined ? STARTED_AT : input.startedAt,
      closed: input.closed ?? false,
      services: service,
      effects,
      now: input.now ?? (() => STARTED_AT + 10 * MINUTE),
    }),
  );

describe('useMilestoneAlerts', () => {
  it('does nothing while the stopwatch does not run (HPP not confirmed)', async () => {
    const service = serviceOf();
    const { result } = await run(service, createFakeEffects(), { startedAt: null });
    expect(service.start).not.toHaveBeenCalled();
    expect(service.check).not.toHaveBeenCalled();
    expect(result.current.alert).toBeNull();
  });

  it('starts once and checks right away, with no alert when nothing is due', async () => {
    const service = serviceOf();
    const { result } = await run(service);
    await waitFor(() => expect(service.check).toHaveBeenCalledTimes(1));
    expect(service.start).toHaveBeenCalledTimes(1);
    expect(service.start).toHaveBeenCalledWith(ATTENTION, STARTED_AT);
    expect(service.check).toHaveBeenCalledWith(ATTENTION, STARTED_AT);
    expect(result.current.alert).toBeNull();
  });

  it('shows a live alert and vibrates and plays the sound (CA-12.6, CA-12.9)', async () => {
    const effects = createFakeEffects();
    const service = serviceOf({
      alert: { milestone: MILESTONE_10, skipped: [], live: true },
      preferences: BOTH,
      clockChange: null,
    });
    const { result } = await run(service, effects);
    await waitFor(() => expect(result.current.alert).not.toBeNull());
    expect(result.current.alert).toEqual({ milestone: MILESTONE_10, overdueMinutes: 0 });
    expect(effects.vibrations).toBe(1);
    expect(effects.sounds).toBe(1);
  });

  it.each([
    [{ sound: true, vibration: false }, 0, 1],
    [{ sound: false, vibration: true }, 1, 0],
    [{ sound: false, vibration: false }, 0, 0],
  ])('reacts only with the forms that are on %j', async (preferences, vibrations, sounds) => {
    const effects = createFakeEffects();
    const service = serviceOf({
      alert: { milestone: MILESTONE_10, skipped: [], live: true },
      preferences,
      clockChange: null,
    });
    const { result } = await run(service, effects);
    await waitFor(() => expect(result.current.alert).not.toBeNull());
    expect(effects.vibrations).toBe(vibrations);
    expect(effects.sounds).toBe(sounds);
  });

  it('shows a late alert with how late it is and without sound or vibration (CA-12.5)', async () => {
    const effects = createFakeEffects();
    const service = serviceOf({
      alert: { milestone: MILESTONE_10, skipped: [], live: false },
      preferences: BOTH,
      clockChange: null,
    });
    const { result } = await run(service, effects, { now: () => STARTED_AT + 14 * MINUTE });
    await waitFor(() => expect(result.current.alert).not.toBeNull());
    expect(result.current.alert).toEqual({ milestone: MILESTONE_10, overdueMinutes: 4 });
    expect(effects.vibrations).toBe(0);
    expect(effects.sounds).toBe(0);
  });

  it('dismisses the alert', async () => {
    const service = serviceOf({
      alert: { milestone: MILESTONE_10, skipped: [], live: true },
      preferences: BOTH,
      clockChange: null,
    });
    const { result } = await run(service);
    await waitFor(() => expect(result.current.alert).not.toBeNull());
    await act(async () => {
      result.current.dismissAlert();
    });
    expect(result.current.alert).toBeNull();
  });

  it('warns once that the notifications are not available (CA-12.8) and can dismiss it', async () => {
    const service = serviceOf(NO_ALERT, { notifications: 'denied', showNotificationsNotice: true });
    const { result } = await run(service);
    await waitFor(() => expect(result.current.notificationsNotice).toBe(true));
    await act(async () => {
      result.current.dismissNotificationsNotice();
    });
    expect(result.current.notificationsNotice).toBe(false);
  });

  it('does not warn when the notifications work', async () => {
    const service = serviceOf();
    const { result } = await run(service);
    await waitFor(() => expect(service.check).toHaveBeenCalled());
    expect(result.current.notificationsNotice).toBe(false);
  });

  it('says the clock was changed (CA-12.11) and can dismiss it', async () => {
    const service = serviceOf({
      alert: null,
      preferences: BOTH,
      clockChange: { attentionId: ATTENTION, detectedAt: 1, shiftMs: 600_000, source: 'RUNTIME' },
    });
    const { result } = await run(service);
    await waitFor(() => expect(result.current.clockNotice).toBe(true));
    await act(async () => {
      result.current.dismissClockNotice();
    });
    expect(result.current.clockNotice).toBe(false);
  });

  it('stops the notifications and never starts when the attention is closed (CA-12.13)', async () => {
    const service = serviceOf();
    await run(service, createFakeEffects(), { closed: true });
    await waitFor(() => expect(service.stop).toHaveBeenCalledWith(ATTENTION));
    expect(service.start).not.toHaveBeenCalled();
    expect(service.check).not.toHaveBeenCalled();
  });

  it('does not fail the screen when the service fails', async () => {
    const service = serviceOf();
    service.start.mockRejectedValue(new Error('boom'));
    service.check.mockRejectedValue(new Error('boom'));
    service.stop.mockRejectedValue(new Error('boom'));
    const { result } = await run(service);
    await waitFor(() => expect(service.start).toHaveBeenCalled());
    expect(result.current.alert).toBeNull();
    await run(service, createFakeEffects(), { closed: true });
    await waitFor(() => expect(service.stop).toHaveBeenCalled());
  });

  it('checks again every second while the attention is open', async () => {
    jest.useFakeTimers();
    try {
      const service = serviceOf();
      await run(service);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(3_500);
      });
      expect(service.check.mock.calls.length).toBeGreaterThanOrEqual(3);
      expect(service.start).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
});
