/**
 * Applies the result of a send. Each result changes the queue and, for an
 * attention, the attention itself in ONE unit of work, so a crash never leaves
 * the operation removed without the server version recorded, nor the other way
 * around (BR-SYNC-06, BR-SYNC-07, CA-E04.4). Replaying a result is harmless:
 * the revision only grows and the version is the one the server already
 * confirmed.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { UnitOfWork } from '../../../core/database/unit-of-work';
import type { OutboxEntry } from '../domain/outbox-entry';
import type { ConflictInfo } from '../domain/sync-contract';
import type { AttentionSyncStore } from './attention-sync-store';
import { createConflictRegistry } from './conflict-resolver';
import type { OutboxTxRepository } from './outbox-tx-repository';
import { createAttentionPurger } from './purge-attention';

export type SentResult = { readonly status: number; readonly version: string };

export type SyncOutcomeSink = {
  // 200 o 201: la operación sale de la cola y la atención recibe la versión del servidor.
  readonly sent: (entry: OutboxEntry, result: SentResult) => Promise<void>;
  // Error definitivo de la operación: queda `failed` con un motivo corto.
  readonly failed: (entry: OutboxEntry, reason: string) => Promise<void>;
  // 409: se conservan ambas versiones; la operación queda `conflict`.
  readonly conflict: (entry: OutboxEntry, server: ConflictInfo) => Promise<void>;
};

export type SyncOutcomeDeps = {
  readonly unitOfWork: UnitOfWork;
  readonly outbox: OutboxTxRepository;
  readonly attentions: AttentionSyncStore;
};

export const createSyncOutcomeSink = ({
  unitOfWork,
  outbox,
  attentions,
}: SyncOutcomeDeps): SyncOutcomeSink => {
  const purger = createAttentionPurger({ outbox, attentions });
  const conflicts = createConflictRegistry({ outbox, attentions });
  return {
    sent: (entry, result) =>
      unitOfWork.run(async (tx) => {
        const { attentionId } = entry;
        if (attentionId === null) {
          await outbox.remove(tx, entry.id);
          return;
        }
        await attentions.markSynced(tx, attentionId, {
          serverVersion: result.version,
          revision: entry.payloadRevision,
        });
        await outbox.remove(tx, entry.id);
        // Lo anterior ya está dentro de lo que el servidor confirmó: una operación fallida más vieja sobra.
        await outbox.removeSuperseded(tx, attentionId, entry.payloadRevision);
        await purger.purgeIfEligible(tx, attentionId);
      }),
    failed: (entry, reason) =>
      unitOfWork.run(async (tx) => {
        if (entry.attentionId !== null) {
          await outbox.removeFailedExcept(tx, entry.attentionId, entry.id);
        }
        await outbox.markFailed(tx, entry.id, reason);
      }),
    conflict: (entry, server) => unitOfWork.run((tx) => conflicts.register(tx, entry, server)),
  };
};
