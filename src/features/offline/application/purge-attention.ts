/**
 * Local deletion after confirmation (F5, BR-SYNC-07, BR-SYNC-08). It is only
 * evaluated right after a 200 or 201, inside the same transaction that applied
 * the result, and it deletes an attention only if ALL of these hold: its visit
 * is closed, the server confirmed the latest local revision, nothing of it
 * remains in the queue, and it has no conflict. An open attention is never
 * deleted, even if everything was synchronized.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { Tx } from '../../../core/database/unit-of-work';
import type { AttentionSyncRow, AttentionSyncStore } from './attention-sync-store';
import type { OutboxTxRepository } from './outbox-tx-repository';

// Estado de la visita que habilita la eliminación (el cierre lo hacen HU-18 y HU-19).
export const CLOSED_VISIT_STATE = 'CLOSED';

// Decisión pura: dado lo que se sabe de la atención y cuántas operaciones le quedan.
export const isPurgeable = (attention: AttentionSyncRow, remainingOperations: number): boolean =>
  attention.visitState === CLOSED_VISIT_STATE &&
  attention.syncedRevision === attention.localRevision &&
  remainingOperations === 0 &&
  !attention.hasConflict;

export type AttentionPurgerDeps = {
  readonly outbox: OutboxTxRepository;
  readonly attentions: AttentionSyncStore;
};

export type AttentionPurger = {
  // Devuelve true si la atención se eliminó.
  readonly purgeIfEligible: (tx: Tx, attentionId: string) => Promise<boolean>;
};

export const createAttentionPurger = ({
  outbox,
  attentions,
}: AttentionPurgerDeps): AttentionPurger => ({
  purgeIfEligible: async (tx, attentionId) => {
    const attention = await attentions.read(tx, attentionId);
    if (!attention) {
      return false;
    }
    const remaining = await outbox.forAttention(tx, attentionId);
    if (!isPurgeable(attention, remaining.length)) {
      return false;
    }
    await attentions.remove(tx, attentionId);
    return true;
  },
});
