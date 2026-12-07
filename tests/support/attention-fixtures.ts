/**
 * Builders of a new attention with its first state and start event, and a
 * helper to save it through the unit of work of the test composition.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { NewAttentionRecords } from '../../src/features/atencion/application/ports';
import {
  newAttention,
  newStartEvent,
  type ComplexityLevel,
} from '../../src/features/atencion/domain';
import { createSqliteAttentionRepository } from '../../src/features/atencion/infrastructure/sqlite-attention-repository';
import { createTestOffline } from './offline-fakes';

export type AttentionSeed = {
  readonly n: number;
  readonly userId?: string;
  readonly openedAt?: number;
  readonly complexity?: ComplexityLevel;
};

const uuid = (kind: string, n: number): string =>
  `${kind}${n.toString(16).padStart(7, '0')}-0000-4000-8000-000000000000`;

export const recordsFor = ({
  n,
  userId = 'user-1',
  openedAt = 1_000 + n,
  complexity = 'LOW',
}: AttentionSeed): NewAttentionRecords => {
  const attention = newAttention({
    attentionId: uuid('a', n),
    visitId: uuid('b', n),
    userId,
    openedAt,
    openedOffsetMin: -300,
  });
  return {
    attention,
    stateChange: {
      id: uuid('c', n),
      attentionId: attention.attentionId,
      ord: 1,
      state: 'OPEN',
      occurredAt: openedAt,
      offsetMin: -300,
      userId,
      reason: null,
      continuesAttention: null,
    },
    startEvent: newStartEvent({
      eventId: uuid('d', n),
      attentionId: attention.attentionId,
      userId,
      occurredAt: openedAt,
      offsetMin: -300,
      complexity,
    }),
  };
};

export const setupAttentionStore = () => {
  const offline = createTestOffline();
  const repository = createSqliteAttentionRepository();
  const save = (records: NewAttentionRecords) =>
    offline.services.unitOfWork.run((tx) => repository.insertNew(tx, records));
  return { ...offline, repository, save, reader: offline.services.reader };
};
