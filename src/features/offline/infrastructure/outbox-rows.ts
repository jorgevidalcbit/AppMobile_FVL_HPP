/**
 * Mapping between outbox rows and outbox entries, shared by the store (single
 * statements) and the transactional repository (inside a unit of work).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { createAppError } from '../../../core/errors/app-error';
import { isOutboxEntryStatus, isOutboxOperation, type OutboxEntry } from '../domain/outbox-entry';
import type { SqlValue } from './sql-database';

export type OutboxRow = {
  readonly id: string;
  readonly entity: string;
  readonly operation: string;
  readonly payload: string;
  readonly idempotency_key: string;
  readonly status: string;
  readonly attempts: number;
  readonly last_error: string | null;
  readonly created_at: number;
  readonly next_attempt_at: number;
  readonly attention_id: string | null;
  readonly payload_revision: number;
  readonly fingerprint: string | null;
  readonly last_attempt_at: number | null;
};

export const OUTBOX_COLUMNS =
  'id, entity, operation, payload, idempotency_key, status, attempts, last_error, created_at, next_attempt_at, attention_id, payload_revision, fingerprint, last_attempt_at';

export const OUTBOX_PLACEHOLDERS = OUTBOX_COLUMNS.split(', ')
  .map(() => '?')
  .join(', ');

const parsePayload = (raw: string): unknown => {
  try {
    return JSON.parse(raw);
  } catch {
    // El handler recibe null y lo rechaza: la entrada queda como fallida en lugar de bloquear la cola.
    return null;
  }
};

export const rowToEntry = (row: OutboxRow): OutboxEntry => {
  const { operation, status } = row;
  // Las restricciones CHECK lo impiden; si llega a pasar, la base está dañada.
  if (!isOutboxOperation(operation) || !isOutboxEntryStatus(status)) {
    throw createAppError('storage', 'Corrupted outbox row');
  }
  return {
    id: row.id,
    entity: row.entity,
    operation,
    payload: parsePayload(row.payload),
    idempotencyKey: row.idempotency_key,
    status,
    attempts: row.attempts,
    lastError: row.last_error,
    createdAt: row.created_at,
    nextAttemptAt: row.next_attempt_at,
    attentionId: row.attention_id,
    payloadRevision: row.payload_revision,
    fingerprint: row.fingerprint,
    lastAttemptAt: row.last_attempt_at,
  };
};

export const entryToParams = (entry: OutboxEntry): SqlValue[] => [
  entry.id,
  entry.entity,
  entry.operation,
  JSON.stringify(entry.payload),
  entry.idempotencyKey,
  entry.status,
  entry.attempts,
  entry.lastError,
  entry.createdAt,
  entry.nextAttemptAt,
  entry.attentionId,
  entry.payloadRevision,
  entry.fingerprint,
  entry.lastAttemptAt,
];
