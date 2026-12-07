/**
 * Conflict registry: when the server says its version is not the one the app
 * knew (409), nothing is adopted and nothing is lost. The operation becomes
 * `conflict` (it is not retried), the attention keeps the local data and the
 * server version and summary the server reported, and the rest of the
 * operations of that attention are dropped because a later reconciliation
 * rebuilds the body from the attention (BR-SYNC-04, BR-SYNC-07, F4).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.1
 */

import type { Tx } from '../../../core/database/unit-of-work';
import type { OutboxEntry } from '../domain/outbox-entry';
import type { ConflictInfo } from '../domain/sync-contract';
import type { AttentionSyncStore } from './attention-sync-store';
import type { OutboxTxRepository } from './outbox-tx-repository';

export const CONFLICT_REASON = 'conflict';

export type ConflictRegistryDeps = {
  readonly outbox: OutboxTxRepository;
  readonly attentions: AttentionSyncStore;
};

export type ConflictRegistry = {
  // Dentro de la transacción del llamador: todo se registra o nada.
  readonly register: (tx: Tx, entry: OutboxEntry, server: ConflictInfo) => Promise<void>;
};

export const createConflictRegistry = ({
  outbox,
  attentions,
}: ConflictRegistryDeps): ConflictRegistry => ({
  register: async (tx, entry, server) => {
    const { attentionId } = entry;
    if (attentionId !== null) {
      // Solo puede haber una `failed` o `conflict` por atención: la fallida vieja queda superada.
      await outbox.removeFailedExcept(tx, attentionId, entry.id);
      await outbox.removePending(tx, attentionId, entry.id);
    }
    await outbox.markConflict(tx, entry.id, CONFLICT_REASON);
    if (attentionId !== null) {
      await attentions.markConflict(tx, attentionId, server);
    }
  },
});
