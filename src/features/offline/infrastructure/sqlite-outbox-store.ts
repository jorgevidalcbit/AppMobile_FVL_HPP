/**
 * Outbox store over the SQL port. Every operation is a single statement, so it
 * is atomic without explicit transactions, and every read has a LIMIT.
 *
 * @author Juan David Romero
 * @version 1.3.0
 */

import type { OutboxCounts, OutboxStore } from '../application/outbox-store';
import { MAX_ATTEMPTS_REASON_PREFIX } from '../domain/outbox-entry';
import {
  entryToParams,
  OUTBOX_COLUMNS,
  OUTBOX_PLACEHOLDERS,
  rowToEntry,
  type OutboxRow,
} from './outbox-rows';
import type { SqlDatabase } from './sql-database';
import { toStorageError } from './storage-errors';

// Por atención solo se ofrece su operación más antigua: la segunda espera a que la primera se resuelva,
// porque la primera puede haber llegado al servidor sin que la app lo supiera (misma llave, mismo resultado).
const firstPerAttention = (rows: readonly OutboxRow[]): readonly OutboxRow[] => {
  const seen = new Set<string>();
  return rows.filter((row) => {
    if (row.attention_id === null) {
      return true;
    }
    if (seen.has(row.attention_id)) {
      return false;
    }
    seen.add(row.attention_id);
    return true;
  });
};

// Hay otra operación `pending` de la misma atención: esta no puede volver a `pending` (índice único).
const HAS_PENDING_SIBLING = `attention_id IS NOT NULL AND EXISTS (
  SELECT 1 FROM outbox AS other
  WHERE other.attention_id = outbox.attention_id AND other.status = 'pending' AND other.id <> outbox.id
)`;

// La cola se envía en orden: una entrada que todavía espera su reintento detiene a las siguientes.
const duePrefix = (rows: readonly OutboxRow[], now: number): readonly OutboxRow[] => {
  const firstWaiting = rows.findIndex((row) => row.next_attempt_at > now);
  return firstWaiting === -1 ? rows : rows.slice(0, firstWaiting);
};

export const createSqliteOutboxStore = (getDatabase: () => Promise<SqlDatabase>): OutboxStore => {
  const withDatabase = async <T>(operation: (database: SqlDatabase) => Promise<T>): Promise<T> => {
    try {
      return await operation(await getDatabase());
    } catch (error) {
      throw toStorageError(error);
    }
  };

  return {
    enqueue: (entry) =>
      withDatabase(async (database) => {
        await database.run(
          `INSERT INTO outbox (${OUTBOX_COLUMNS}) VALUES (${OUTBOX_PLACEHOLDERS})`,
          entryToParams(entry),
        );
      }),
    peekDue: (now, limit) =>
      withDatabase(async (database) => {
        // `sending` aquí es lo que quedó de un ciclo interrumpido (no hay otro ciclo en curso).
        // Una operación fallida por agotar sus intentos pudo haber llegado al servidor: lo posterior de esa
        // atención espera a que se reintente a mano, porque partiría de una versión que no la incluye.
        const rows = await database.all<OutboxRow>(
          `SELECT ${OUTBOX_COLUMNS} FROM outbox
           WHERE status IN ('pending', 'sending')
             AND NOT (attention_id IS NOT NULL AND EXISTS (
               SELECT 1 FROM outbox AS blocker
               WHERE blocker.attention_id = outbox.attention_id AND blocker.status = 'failed'
                 AND blocker.last_error LIKE ? AND blocker.seq < outbox.seq
             ))
           ORDER BY seq LIMIT ?`,
          [`${MAX_ATTEMPTS_REASON_PREFIX}%`, limit],
        );
        return duePrefix(firstPerAttention(rows), now).map(rowToEntry);
      }),
    markSending: (ids, attemptedAt) =>
      withDatabase(async (database) => {
        if (ids.length === 0) {
          return;
        }
        const placeholders = ids.map(() => '?').join(', ');
        await database.run(
          `UPDATE outbox SET status = 'sending', last_attempt_at = ? WHERE id IN (${placeholders})`,
          [attemptedAt, ...ids],
        );
      }),
    markSent: (id) =>
      withDatabase(async (database) => {
        await database.run('DELETE FROM outbox WHERE id = ?', [id]);
      }),
    markFailed: (id, reason) =>
      withDatabase(async (database) => {
        await database.run("UPDATE outbox SET status = 'failed', last_error = ? WHERE id = ?", [
          reason,
          id,
        ]);
      }),
    scheduleRetry: (id, { attempts, nextAttemptAt, lastError }) =>
      withDatabase(async (database) => {
        // Con una `pending` más nueva de la misma atención, la operación sigue `sending` (pendiente de
        // reenvío con su misma llave) para no repetir `pending`; el siguiente ciclo la ofrece primero.
        await database.run(
          `UPDATE outbox SET
             status = CASE WHEN ${HAS_PENDING_SIBLING} THEN 'sending' ELSE 'pending' END,
             attempts = ?, next_attempt_at = ?, last_error = ?
           WHERE id = ?`,
          [attempts, nextAttemptAt, lastError, id],
        );
      }),
    releaseSending: () =>
      withDatabase(async (database) => {
        await database.run(
          `UPDATE outbox SET status = 'pending' WHERE status = 'sending' AND NOT (${HAS_PENDING_SIBLING})`,
        );
      }),
    count: () =>
      withDatabase(async (database) => {
        const row = await database.first<{ readonly total: number }>(
          'SELECT COUNT(*) AS total FROM outbox',
        );
        return row?.total ?? 0;
      }),
    countByStatus: () =>
      withDatabase(async (database) => {
        const rows = await database.all<{ readonly status: string; readonly total: number }>(
          'SELECT status, COUNT(*) AS total FROM outbox GROUP BY status',
        );
        const totalOf = (status: string): number =>
          rows.find((row) => row.status === status)?.total ?? 0;
        const counts: OutboxCounts = {
          pending: totalOf('pending'),
          sending: totalOf('sending'),
          failed: totalOf('failed'),
          conflict: totalOf('conflict'),
        };
        return counts;
      }),
  };
};
