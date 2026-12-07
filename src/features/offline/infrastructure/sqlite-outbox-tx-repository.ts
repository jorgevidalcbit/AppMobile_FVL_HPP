/**
 * Transactional outbox repository over a unit-of-work transaction. Every
 * statement is parameterized.
 *
 * @author Jorge Vidal Orozco
 * @version 1.3.0
 */

import type { OutboxTxRepository } from '../application/outbox-tx-repository';
import { MAX_ATTEMPTS_REASON_PREFIX } from '../domain/outbox-entry';
import {
  entryToParams,
  OUTBOX_COLUMNS,
  OUTBOX_PLACEHOLDERS,
  rowToEntry,
  type OutboxRow,
} from './outbox-rows';

export const createSqliteOutboxTxRepository = (): OutboxTxRepository => ({
  forAttention: async (tx, attentionId) =>
    (
      await tx.query<OutboxRow>(
        `SELECT ${OUTBOX_COLUMNS} FROM outbox WHERE attention_id = ? ORDER BY seq`,
        [attentionId],
      )
    ).map(rowToEntry),
  insert: (tx, entry) =>
    tx.exec(
      `INSERT INTO outbox (${OUTBOX_COLUMNS}) VALUES (${OUTBOX_PLACEHOLDERS})`,
      entryToParams(entry),
    ),
  remove: (tx, id) => tx.exec('DELETE FROM outbox WHERE id = ?', [id]),
  keepForResend: (tx, id) =>
    tx.exec("UPDATE outbox SET status = 'sending' WHERE id = ? AND status = 'pending'", [id]),
  markFailed: (tx, id, reason) =>
    tx.exec("UPDATE outbox SET status = 'failed', last_error = ? WHERE id = ?", [reason, id]),
  markConflict: (tx, id, reason) =>
    tx.exec("UPDATE outbox SET status = 'conflict', last_error = ? WHERE id = ?", [reason, id]),
  removePending: (tx, attentionId, exceptId) =>
    tx.exec("DELETE FROM outbox WHERE attention_id = ? AND status = 'pending' AND id <> ?", [
      attentionId,
      exceptId,
    ]),
  removeFailedExcept: (tx, attentionId, keepId) =>
    tx.exec("DELETE FROM outbox WHERE attention_id = ? AND status = 'failed' AND id <> ?", [
      attentionId,
      keepId,
    ]),
  removeSuperseded: (tx, attentionId, upToRevision) =>
    tx.exec(
      `DELETE FROM outbox
       WHERE attention_id = ? AND payload_revision <= ? AND status IN ('pending', 'failed')`,
      [attentionId, upToRevision],
    ),
  retryFailed: async (tx, now, attentionId) => {
    const scope = attentionId === null ? '' : ' AND attention_id = ?';
    const scopeParams = attentionId === null ? [] : [attentionId];
    const exhausted = `${MAX_ATTEMPTS_REASON_PREFIX}%`;
    const hasPendingSibling = `EXISTS (
      SELECT 1 FROM outbox AS other
      WHERE other.attention_id = outbox.attention_id AND other.status = 'pending'
    )`;
    // Una fallida por una respuesta definitiva (4xx) con una `pending` más nueva ya está superada por
    // esa (trae todo el cuerpo). La fallida por agotar intentos no: pudo haberse aplicado y se conserva.
    await tx.exec(
      `DELETE FROM outbox
       WHERE status = 'failed' AND attention_id IS NOT NULL${scope}
         AND COALESCE(last_error, '') NOT LIKE ? AND ${hasPendingSibling}`,
      [...scopeParams, exhausted],
    );
    const row = await tx.first<{ readonly total: number }>(
      `SELECT COUNT(*) AS total FROM outbox WHERE status = 'failed'${scope}`,
      scopeParams,
    );
    // Con una `pending` más nueva no puede haber dos `pending`: la fallida vuelve como la operación que
    // se reenvía primero (`sending`, misma llave) y la nueva espera detrás.
    await tx.exec(
      `UPDATE outbox SET status = 'sending', attempts = 0, next_attempt_at = ?, last_error = NULL
       WHERE status = 'failed' AND attention_id IS NOT NULL${scope} AND ${hasPendingSibling}`,
      [now, ...scopeParams],
    );
    await tx.exec(
      `UPDATE outbox SET status = 'pending', attempts = 0, next_attempt_at = ?, last_error = NULL
       WHERE status = 'failed'${scope}`,
      [now, ...scopeParams],
    );
    return row?.total ?? 0;
  },
});
