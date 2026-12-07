/**
 * Reusable trigger for "now is a good moment to sync": the network came back
 * or the app returned to the foreground. Any feature (the session today, the
 * outbox tomorrow) subscribes a task; each event runs it at most once and
 * never more often than the minimum interval, to save battery.
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

import { createSyncRunner, SYNC_MIN_INTERVAL_MS, type SyncReason } from './sync-runner';

// Lo que reporta el dispositivo; el resto de motivos (inicio, manual, tras guardar) los pide la app.
export type SyncTriggerReason = Extract<SyncReason, 'network-restored' | 'app-foreground'>;

export type SyncTriggerListener = (reason: SyncTriggerReason) => void;

export type SyncTriggerSource = {
  readonly subscribe: (listener: SyncTriggerListener) => () => void;
};

export const SYNC_TRIGGER_MIN_INTERVAL_MS = SYNC_MIN_INTERVAL_MS;

export type ThrottledSyncDeps = {
  readonly source: SyncTriggerSource;
  readonly run: (reason: SyncTriggerReason) => Promise<unknown>;
  readonly now: () => number;
  readonly minIntervalMs?: number;
};

export const startThrottledSync = ({
  source,
  run,
  now,
  minIntervalMs = SYNC_TRIGGER_MIN_INTERVAL_MS,
}: ThrottledSyncDeps): (() => void) => {
  const runner = createSyncRunner({
    run: (reason) => run(reason as SyncTriggerReason),
    now,
    minIntervalMs,
  });
  return source.subscribe((reason) => {
    runner.request(reason);
  });
};
