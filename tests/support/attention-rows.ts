/**
 * Writes a minimal attention and its pending operation inside a transaction,
 * calling `between` after each row so tests can interrupt at a chosen point.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { Tx } from '../../src/core/database/unit-of-work';

export const insertAttentionRows = async (
  tx: Tx,
  attentionId: string,
  between: () => void = () => undefined,
): Promise<void> => {
  await tx.exec(
    `INSERT INTO attention (attention_id, visit_id, user_id, opened_at, opened_offset_min, visit_state, current_step)
     VALUES (?, ?, 'user-1', 1000, -300, 'OPEN', 'P01')`,
    [attentionId, `visit-${attentionId}`],
  );
  between();
  await tx.exec(
    `INSERT INTO outbox (id, entity, operation, payload, idempotency_key, status, created_at, next_attempt_at, attention_id)
     VALUES (?, 'hpp-attention', 'create', '{}', ?, 'pending', 1, 1, ?)`,
    [`op-${attentionId}`, `key-${attentionId}`, attentionId],
  );
  between();
};
