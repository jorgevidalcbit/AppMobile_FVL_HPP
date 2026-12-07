/**
 * Decides when a synchronization pass may start (RNF-07, F6). The triggers are
 * the app start, the return to the foreground, the network coming back, the
 * user's manual request and the end of a save. The automatic ones never run
 * more often than the minimum interval, to save battery; the manual one and the
 * one after a save skip that wait because the user or the data just changed.
 * Only one pass runs at a time: an immediate request that arrives while one is
 * running is not lost, it triggers one more pass when the current one ends
 * (the data it carries may have been saved after the running pass read the
 * queue).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

export type SyncReason =
  'app-start' | 'app-foreground' | 'network-restored' | 'manual' | 'after-save';

// Cambiar de red o de app genera ráfagas de eventos; 30 s entre intentos evita despertar la radio en cada uno.
export const SYNC_MIN_INTERVAL_MS = 30_000;

// Lo pidió el usuario o acaba de cambiar el dato: no espera el intervalo mínimo.
export const isImmediateReason = (reason: SyncReason): boolean =>
  reason === 'manual' || reason === 'after-save';

export type SyncRequestResult =
  // Empezó una pasada ahora.
  | 'started'
  // Ya había una pasada en curso: se hará otra al terminar.
  | 'queued'
  // Se ignoró: había una pasada en curso o el último intento fue hace menos del intervalo mínimo.
  | 'throttled';

export type SyncRunner = {
  readonly request: (reason: SyncReason) => SyncRequestResult;
  readonly isRunning: () => boolean;
};

export type SyncRunnerDeps = {
  readonly run: (reason: SyncReason) => Promise<unknown>;
  readonly now: () => number;
  readonly minIntervalMs?: number;
};

export const createSyncRunner = ({
  run,
  now,
  minIntervalMs = SYNC_MIN_INTERVAL_MS,
}: SyncRunnerDeps): SyncRunner => {
  let lastStartedAt: number | null = null;
  let running = false;
  let rerunRequested = false;

  const start = (reason: SyncReason): void => {
    running = true;
    lastStartedAt = now();
    // La pasada arranca en el acto (sin esperar un turno) y un fallo suyo no detiene las siguientes.
    let pass: Promise<unknown>;
    try {
      pass = Promise.resolve(run(reason));
    } catch {
      pass = Promise.resolve();
    }
    void pass
      .catch(() => undefined)
      .finally(() => {
        running = false;
        if (rerunRequested) {
          rerunRequested = false;
          start('after-save');
        }
      });
  };

  return {
    isRunning: () => running,
    request: (reason) => {
      if (running) {
        if (isImmediateReason(reason)) {
          rerunRequested = true;
          return 'queued';
        }
        return 'throttled';
      }
      if (
        !isImmediateReason(reason) &&
        lastStartedAt !== null &&
        now() - lastStartedAt < minIntervalMs
      ) {
        return 'throttled';
      }
      start(reason);
      return 'started';
    },
  };
};
