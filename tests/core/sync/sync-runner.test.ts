/**
 * Tests for the sync runner with a simulated clock: automatic triggers wait
 * the minimum interval, manual and after-save requests do not, only one pass
 * runs at a time, and an immediate request during a pass is not lost.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  createSyncRunner,
  isImmediateReason,
  SYNC_MIN_INTERVAL_MS,
  type SyncReason,
} from '../../../src/core/sync/sync-runner';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const setup = (minIntervalMs?: number) => {
  const clock = { now: 1_000_000 };
  const reasons: SyncReason[] = [];
  const gates: (() => void)[] = [];
  const run = jest.fn((reason: SyncReason) => {
    reasons.push(reason);
    return new Promise<void>((resolve) => {
      gates.push(resolve);
    });
  });
  const runner = createSyncRunner({
    run,
    now: () => clock.now,
    ...(minIntervalMs === undefined ? {} : { minIntervalMs }),
  });
  const finish = async () => {
    gates.shift()?.();
    await flush();
  };
  return { runner, clock, reasons, run, finish };
};

describe('isImmediateReason', () => {
  it('is true only for what the user asked or just changed', () => {
    expect(isImmediateReason('manual')).toBe(true);
    expect(isImmediateReason('after-save')).toBe(true);
    expect(isImmediateReason('app-start')).toBe(false);
    expect(isImmediateReason('app-foreground')).toBe(false);
    expect(isImmediateReason('network-restored')).toBe(false);
  });
});

describe('createSyncRunner: automatic triggers', () => {
  it('starts the first pass at once, for any automatic reason', () => {
    for (const reason of ['app-start', 'app-foreground', 'network-restored'] as const) {
      const s = setup();
      expect(s.runner.request(reason)).toBe('started');
      expect(s.reasons).toEqual([reason]);
    }
  });

  it('waits the minimum interval between automatic passes', async () => {
    const s = setup();
    s.runner.request('app-start');
    await s.finish();
    s.clock.now += SYNC_MIN_INTERVAL_MS - 1;
    expect(s.runner.request('network-restored')).toBe('throttled');
    s.clock.now += 1;
    expect(s.runner.request('network-restored')).toBe('started');
    expect(s.reasons).toEqual(['app-start', 'network-restored']);
  });

  it('is 30 seconds by default', () => {
    expect(SYNC_MIN_INTERVAL_MS).toBe(30_000);
  });

  it('ignores an automatic trigger while a pass is running, and does not queue it', async () => {
    const s = setup(0);
    s.runner.request('network-restored');
    expect(s.runner.isRunning()).toBe(true);
    expect(s.runner.request('app-foreground')).toBe('throttled');
    await s.finish();
    expect(s.run).toHaveBeenCalledTimes(1);
    expect(s.runner.isRunning()).toBe(false);
  });
});

describe('createSyncRunner: immediate requests', () => {
  it('skips the minimum interval for a manual request and for the one after a save', async () => {
    const s = setup();
    s.runner.request('app-start');
    await s.finish();
    expect(s.runner.request('manual')).toBe('started');
    await s.finish();
    expect(s.runner.request('after-save')).toBe('started');
    expect(s.reasons).toEqual(['app-start', 'manual', 'after-save']);
  });

  it('makes an automatic trigger wait after an immediate pass too', async () => {
    const s = setup();
    s.runner.request('after-save');
    await s.finish();
    s.clock.now += 5_000;
    expect(s.runner.request('app-foreground')).toBe('throttled');
  });

  it('runs one more pass when a save finishes while a pass is running', async () => {
    const s = setup();
    s.runner.request('network-restored');
    expect(s.runner.request('after-save')).toBe('queued');
    expect(s.run).toHaveBeenCalledTimes(1);
    await s.finish();
    expect(s.run).toHaveBeenCalledTimes(2);
    expect(s.reasons).toEqual(['network-restored', 'after-save']);
    await s.finish();
    expect(s.runner.isRunning()).toBe(false);
  });

  it('runs a single extra pass however many saves arrive during one pass', async () => {
    const s = setup();
    s.runner.request('manual');
    s.runner.request('after-save');
    s.runner.request('after-save');
    s.runner.request('manual');
    await s.finish();
    await s.finish();
    expect(s.run).toHaveBeenCalledTimes(2);
    expect(s.runner.isRunning()).toBe(false);
  });
});

describe('createSyncRunner: failures', () => {
  it('keeps working after a pass that rejects', async () => {
    const clock = { now: 0 };
    const run = jest
      .fn<Promise<void>, [SyncReason]>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(undefined);
    const runner = createSyncRunner({ run, now: () => clock.now, minIntervalMs: 0 });
    runner.request('network-restored');
    await flush();
    expect(runner.request('network-restored')).toBe('started');
    await flush();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('keeps working after a pass that throws before returning a promise', async () => {
    const clock = { now: 0 };
    const run = jest.fn((): Promise<void> => {
      throw new Error('boom');
    });
    const runner = createSyncRunner({ run, now: () => clock.now, minIntervalMs: 0 });
    expect(runner.request('manual')).toBe('started');
    await flush();
    expect(runner.isRunning()).toBe(false);
    expect(runner.request('manual')).toBe('started');
  });
});
