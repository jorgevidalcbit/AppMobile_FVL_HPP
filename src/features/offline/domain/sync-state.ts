/**
 * Visible synchronization state of an attention, derived from the attention's
 * revisions and its operations in the outbox. Pure and total: any combination
 * of inputs maps to exactly one of five states (BR-SYNC-01, F6).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { OutboxEntryStatus } from './outbox-entry';

export const SYNC_VISIBLE_STATES = ['saved', 'pending', 'synced', 'error', 'conflict'] as const;

export type SyncVisibleState = (typeof SYNC_VISIBLE_STATES)[number];

export type SyncStateAttention = {
  readonly localRevision: number;
  readonly syncedRevision: number;
};

export type SyncStateOperation = {
  readonly status: OutboxEntryStatus;
  readonly lastAttemptAt: number | null;
};

// Precedencia: conflicto, error, sincronizado, guardado y, en cualquier otro caso, pendiente.
export const syncStateOf = (
  attention: SyncStateAttention,
  operations: readonly SyncStateOperation[],
  requiresReauth: boolean,
): SyncVisibleState => {
  if (operations.some((operation) => operation.status === 'conflict')) {
    return 'conflict';
  }
  if (operations.some((operation) => operation.status === 'failed')) {
    return 'error';
  }
  if (operations.length === 0 && attention.syncedRevision === attention.localRevision) {
    return 'synced';
  }
  const neverOffered = operations.every((operation) => operation.lastAttemptAt === null);
  // Sin operaciones y sin igualdad de revisiones no hay nada que enviar: se muestra como pendiente.
  return operations.length > 0 && neverOffered && !requiresReauth ? 'saved' : 'pending';
};

export const isSyncVisibleState = (value: unknown): value is SyncVisibleState =>
  SYNC_VISIBLE_STATES.some((state) => state === value);
