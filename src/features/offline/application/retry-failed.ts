/**
 * Manual retry of failed operations (BR-SYNC-13): each one goes back to
 * `pending` with 0 attempts, due now and the SAME idempotency key, because its
 * body did not change. Operations of other attentions are not touched when an
 * attention is given. It never touches a `conflict` (that one waits for the
 * user's resolution).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { UnitOfWork } from '../../../core/database/unit-of-work';
import type { OutboxTxRepository } from './outbox-tx-repository';

export type RetryFailedDeps = {
  readonly unitOfWork: UnitOfWork;
  readonly outbox: OutboxTxRepository;
  readonly now: () => number;
};

export const createRetryFailed =
  ({ unitOfWork, outbox, now }: RetryFailedDeps) =>
  (attentionId: string | null = null): Promise<number> =>
    unitOfWork.run((tx) => outbox.retryFailed(tx, now(), attentionId));
