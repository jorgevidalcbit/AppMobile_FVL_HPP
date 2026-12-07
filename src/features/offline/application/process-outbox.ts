/**
 * Sync engine (F4): sends the outbox in small batches and in arrival order, one
 * entry at a time, and leaves what to do with each answer to the outcome sink.
 *
 * - `200`/`201`: the operation leaves the queue and the attention records the
 *   server version (all in one transaction, in the sink).
 * - No answer or no network: nothing is lost or consumed; the cycle stops and
 *   the operation goes back to `pending` with the same key.
 * - `401`: the cycle stops, the operation stays `pending` with the reason
 *   «reauth-required» and the session is asked to authenticate again.
 * - `409`: both versions are kept and the operation becomes `conflict`.
 * - Other 4xx: the operation becomes `failed` with a short reason.
 * - Temporary failures: wait with backoff (and the server's Retry-After); at the
 *   eighth failed attempt the operation becomes `failed`.
 *
 * Callers must not run two cycles at once (the composition keeps one in flight).
 *
 * @author Juan David Romero
 * @version 2.0.1
 */

import { MAX_ATTEMPTS_REASON_PREFIX, type OutboxEntry } from '../domain/outbox-entry';
import {
  hasExhaustedAttempts,
  RETRY_POLICY,
  retryDelayMs,
  type RetryPolicy,
} from '../domain/retry-policy';
import type { SendOutcome } from '../domain/sync-contract';
import type { EntitySyncHandler, OutboxRequest } from './entity-sync-handler';
import type { OutboxStore } from './outbox-store';
import type { OutboxTransport } from './outbox-transport';
import type { SyncOutcomeSink } from './sync-outcome';

// Lotes pequeños: poca memoria en gama baja y poco trabajo perdido si el sistema suspende la app.
export const OUTBOX_BATCH_SIZE = 10;
// Tope por ciclo para no acaparar la red ni la batería; el siguiente disparo continúa.
export const OUTBOX_MAX_BATCHES_PER_CYCLE = 50;

// Motivo que queda en la operación cuando el envío espera una nueva autenticación.
export const REAUTH_REASON = 'reauth-required';

export type OutboxCycleStop =
  'empty' | 'offline' | 'reauth-required' | 'retry-later' | 'batch-limit';

export type OutboxCycleResult = {
  readonly sent: number;
  readonly failed: number;
  readonly conflicts: number;
  readonly stoppedBy: OutboxCycleStop;
};

export type ProcessOutboxDeps = {
  readonly store: OutboxStore;
  readonly transport: OutboxTransport;
  readonly handlers: readonly EntitySyncHandler[];
  readonly sink: SyncOutcomeSink;
  readonly onUnauthorized: () => void;
  readonly now: () => number;
  readonly random: () => number;
  readonly policy?: RetryPolicy;
  readonly batchSize?: number;
  readonly maxBatches?: number;
};

type EntryResult = {
  readonly sent: number;
  readonly failed: number;
  readonly conflicts: number;
  readonly stop: OutboxCycleStop | null;
};

const SENT: EntryResult = { sent: 1, failed: 0, conflicts: 0, stop: null };
const FAILED: EntryResult = { sent: 0, failed: 1, conflicts: 0, stop: null };
const CONFLICTED: EntryResult = { sent: 0, failed: 0, conflicts: 1, stop: null };
const stopWith = (stop: OutboxCycleStop): EntryResult => ({
  sent: 0,
  failed: 0,
  conflicts: 0,
  stop,
});

const sendSafely = async (
  transport: OutboxTransport,
  request: OutboxRequest,
  idempotencyKey: string,
): Promise<SendOutcome> => {
  try {
    return await transport.send(request, idempotencyKey);
  } catch {
    // El transporte no debería lanzar; si lo hace, se trata como temporal para no perder la entrada.
    return { kind: 'transient', reason: 'unexpected-error', retryAfterSeconds: null };
  }
};

const buildRequest = async (
  handler: EntitySyncHandler,
  entry: OutboxEntry,
): Promise<OutboxRequest | null> => {
  try {
    return await handler.toRequest(entry);
  } catch {
    return null;
  }
};

export const processOutbox = (deps: ProcessOutboxDeps) => {
  const {
    store,
    transport,
    sink,
    onUnauthorized,
    now,
    random,
    policy = RETRY_POLICY,
    batchSize = OUTBOX_BATCH_SIZE,
    maxBatches = OUTBOX_MAX_BATCHES_PER_CYCLE,
  } = deps;
  const handlers = new Map(deps.handlers.map((handler) => [handler.entity, handler]));

  const retryLater = async (
    entry: OutboxEntry,
    reason: string,
    retryAfterSeconds: number | null,
  ): Promise<EntryResult> => {
    const attempts = entry.attempts + 1;
    if (hasExhaustedAttempts(attempts, policy)) {
      await sink.failed(entry, `${MAX_ATTEMPTS_REASON_PREFIX} ${reason}`);
      return { ...FAILED, stop: 'retry-later' };
    }
    await store.scheduleRetry(entry.id, {
      attempts,
      nextAttemptAt: now() + retryDelayMs(attempts, random(), policy, retryAfterSeconds),
      lastError: reason,
    });
    // El servidor está fallando: el resto fallaría igual y seguir rompería el orden.
    return stopWith('retry-later');
  };

  const awaitReauthentication = async (entry: OutboxEntry): Promise<EntryResult> => {
    onUnauthorized();
    // Sigue pendiente, sin consumir intentos y con el motivo a la vista.
    await store.scheduleRetry(entry.id, {
      attempts: entry.attempts,
      nextAttemptAt: entry.nextAttemptAt,
      lastError: REAUTH_REASON,
    });
    return stopWith('reauth-required');
  };

  const processEntry = async (entry: OutboxEntry): Promise<EntryResult> => {
    const handler = handlers.get(entry.entity);
    if (!handler) {
      // Sin handler no se puede enviar, pero tampoco se borra: queda visible como fallida.
      await sink.failed(entry, 'no-handler');
      return FAILED;
    }
    const request = await buildRequest(handler, entry);
    if (!request) {
      await sink.failed(entry, 'invalid-payload');
      return FAILED;
    }
    const outcome = await sendSafely(transport, request, entry.idempotencyKey);
    switch (outcome.kind) {
      case 'sent':
        await sink.sent(entry, { status: outcome.status, version: outcome.version });
        return SENT;
      case 'network':
        return stopWith('offline');
      case 'unauthorized':
        return awaitReauthentication(entry);
      case 'conflict':
        await sink.conflict(entry, outcome.server);
        return CONFLICTED;
      case 'rejected':
        await sink.failed(entry, outcome.reason);
        return FAILED;
      case 'transient':
        return retryLater(entry, outcome.reason, outcome.retryAfterSeconds);
    }
  };

  const add = (totals: OutboxCycleResult, result: EntryResult): OutboxCycleResult => ({
    sent: totals.sent + result.sent,
    failed: totals.failed + result.failed,
    conflicts: totals.conflicts + result.conflicts,
    stoppedBy: result.stop ?? totals.stoppedBy,
  });

  const processEntries = async (
    entries: readonly OutboxEntry[],
    totals: OutboxCycleResult,
  ): Promise<{ readonly totals: OutboxCycleResult; readonly stopped: boolean }> => {
    const [entry, ...rest] = entries;
    if (!entry) {
      return { totals, stopped: false };
    }
    const result = await processEntry(entry);
    const next = add(totals, result);
    return result.stop ? { totals: next, stopped: true } : processEntries(rest, next);
  };

  const processBatches = async (
    remaining: number,
    totals: OutboxCycleResult,
  ): Promise<OutboxCycleResult> => {
    if (remaining === 0) {
      // Se alcanzó el tope de lotes: solo es 'batch-limit' si todavía queda algo listo para enviar.
      const left = await store.peekDue(now(), 1);
      return { ...totals, stoppedBy: left.length === 0 ? 'empty' : 'batch-limit' };
    }
    const batch = await store.peekDue(now(), batchSize);
    if (batch.length === 0) {
      return { ...totals, stoppedBy: 'empty' };
    }
    await store.markSending(
      batch.map((entry) => entry.id),
      now(),
    );
    const { totals: next, stopped } = await processEntries(batch, totals);
    // Un lote corto no significa cola vacía: la segunda operación de una atención espera a la primera.
    return stopped ? next : processBatches(remaining - 1, next);
  };

  return async (): Promise<OutboxCycleResult> => {
    // Lo que quedó en 'sending' es de un ciclo interrumpido: se reenvía con la misma llave de idempotencia.
    await store.releaseSending();
    try {
      return await processBatches(maxBatches, {
        sent: 0,
        failed: 0,
        conflicts: 0,
        stoppedBy: 'empty',
      });
    } finally {
      // Al detenerse a mitad de lote, el resto vuelve a 'pending' sin consumir intentos.
      await store.releaseSending();
    }
  };
};
