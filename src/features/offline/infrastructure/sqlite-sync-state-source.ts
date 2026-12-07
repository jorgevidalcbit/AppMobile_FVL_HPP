/**
 * SQL source of the inputs of the visible synchronization state. Every
 * statement is parameterized and bounded by one attention.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { SyncStateSource } from '../application/sync-state-reader';
import { isOutboxEntryStatus } from '../domain/outbox-entry';

type AttentionRow = {
  readonly local_revision: number;
  readonly synced_revision: number;
};

type OperationRow = {
  readonly status: string;
  readonly last_attempt_at: number | null;
};

export const createSqliteSyncStateSource = (): SyncStateSource => ({
  read: async (reader, attentionId) => {
    const attention = await reader.first<AttentionRow>(
      'SELECT local_revision, synced_revision FROM attention WHERE attention_id = ?',
      [attentionId],
    );
    if (!attention) {
      return null;
    }
    const operations = await reader.query<OperationRow>(
      'SELECT status, last_attempt_at FROM outbox WHERE attention_id = ? ORDER BY seq LIMIT 8',
      [attentionId],
    );
    return {
      attention: {
        localRevision: attention.local_revision,
        syncedRevision: attention.synced_revision,
      },
      operations: operations.flatMap((row) =>
        isOutboxEntryStatus(row.status)
          ? [{ status: row.status, lastAttemptAt: row.last_attempt_at }]
          : [],
      ),
    };
  },
});
