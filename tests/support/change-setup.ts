/**
 * Wires the unit of work, the transactional outbox repository and
 * `recordChange` over the SQLite double at the current schema, with
 * deterministic identifiers and clock.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { recordChange } from '../../src/features/offline/application/record-change';
import type { RecordChangeInput } from '../../src/features/offline/application/record-change';
import { createSerializedAccess } from '../../src/features/offline/infrastructure/serialized-access';
import { createSqliteOutboxTxRepository } from '../../src/features/offline/infrastructure/sqlite-outbox-tx-repository';
import { createSqliteUnitOfWork } from '../../src/features/offline/infrastructure/sqlite-unit-of-work';
import { sequentialIds } from './offline-fakes';
import { insertAttention, openAt } from './schema';

export const setupChanges = async (attentionIds: readonly string[] = ['a1']) => {
  const database = await openAt(3);
  for (const id of attentionIds) {
    await insertAttention(database, id);
  }
  const access = createSerializedAccess(async () => database);
  const uow = createSqliteUnitOfWork(access);
  const repository = createSqliteOutboxTxRepository();
  const time = { now: 5_000 };
  const record = recordChange({
    repository,
    ids: { uuid: sequentialIds() },
    clock: { now: () => time.now, offsetMinutes: () => -300 },
  });
  const change = (
    revision: number,
    overrides: Partial<RecordChangeInput> = {},
  ): RecordChangeInput => ({
    entity: 'hpp-attention',
    attentionId: 'a1',
    operation: revision === 1 ? 'create' : 'update',
    payload: { revision },
    payloadRevision: revision,
    fingerprint: `fp-${revision}`,
    ...overrides,
  });
  const save = (input: RecordChangeInput) => uow.run((tx) => record(tx, input));
  const rows = (attentionId = 'a1') =>
    database.all<{
      id: string;
      status: string;
      payload_revision: number;
      attempts: number;
      idempotency_key: string;
      last_attempt_at: number | null;
    }>(
      'SELECT id, status, payload_revision, attempts, idempotency_key, last_attempt_at FROM outbox WHERE attention_id = ? ORDER BY seq',
      [attentionId],
    );
  return { database, uow, repository, time, save, change, rows };
};
