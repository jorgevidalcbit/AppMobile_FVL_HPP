/**
 * Synchronization data of an attention over SQL: the revision and version the
 * server confirmed, the conflict it reported and the deletion of a closed and
 * synchronized attention. Every statement is parameterized.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { AttentionSyncRow, AttentionSyncStore } from '../application/attention-sync-store';

type Row = {
  readonly attention_id: string;
  readonly visit_state: string;
  readonly local_revision: number;
  readonly synced_revision: number;
  readonly server_version: string | null;
  readonly conflict_server_version: string | null;
  readonly conflict_summary: string | null;
};

// Un 409 con un cuerpo mal formado igual deja constancia: el resumen vacío marca que hay conflicto.
const UNKNOWN_SUMMARY = '{}';

const toRow = (row: Row): AttentionSyncRow => ({
  attentionId: row.attention_id,
  visitState: row.visit_state,
  localRevision: row.local_revision,
  syncedRevision: row.synced_revision,
  serverVersion: row.server_version,
  hasConflict: row.conflict_server_version !== null || row.conflict_summary !== null,
});

export const createSqliteAttentionSyncStore = (): AttentionSyncStore => ({
  read: async (reader, attentionId) => {
    const row = await reader.first<Row>(
      `SELECT attention_id, visit_state, local_revision, synced_revision, server_version,
              conflict_server_version, conflict_summary
       FROM attention WHERE attention_id = ?`,
      [attentionId],
    );
    return row ? toRow(row) : null;
  },
  markSynced: (tx, attentionId, { serverVersion, revision }) =>
    tx.exec(
      `UPDATE attention
       SET server_version = ?, synced_revision = MAX(synced_revision, ?)
       WHERE attention_id = ?`,
      [serverVersion, revision, attentionId],
    ),
  markConflict: (tx, attentionId, conflict) =>
    tx.exec(
      `UPDATE attention SET conflict_server_version = ?, conflict_summary = ?
       WHERE attention_id = ?`,
      [conflict.serverVersion, conflict.summary ?? UNKNOWN_SUMMARY, attentionId],
    ),
  remove: (tx, attentionId) =>
    tx.exec('DELETE FROM attention WHERE attention_id = ?', [attentionId]),
});
