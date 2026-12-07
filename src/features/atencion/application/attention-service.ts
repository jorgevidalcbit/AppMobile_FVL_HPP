/**
 * Starts an attention (F2, HU-01). Without a level it creates nothing and answers
 * `NIVEL_REQUERIDO`; with a level it generates the four identifiers on the device and saves the
 * attention, its first state, its start event and its pending operation in ONE transaction, with or
 * without network (CA-01.5, CA-01.7). The level has no setter anywhere: it cannot change during the
 * attention (CA-01.6). The sync pass is asked only after the commit, and a failure of that request
 * never undoes the save.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { UnitOfWork } from '../../../core/database/unit-of-work';
import { createAppError } from '../../../core/errors/app-error';
import type { Clock } from '../../../core/runtime/clock';
import type { IdGenerator } from '../../../core/runtime/id-generator';
import {
  attentionCodeOf,
  isComplexityLevel,
  newAttention,
  newStartEvent,
  type VisitStateChange,
} from '../domain';
import type {
  AttentionRepository,
  ChangePreparer,
  ChangeRecorder,
  NewAttentionRecords,
} from './ports';

export type StartAttentionInput = {
  // Lo que eligió el usuario; `null` o ausente si no eligió.
  readonly level: unknown;
  readonly userId: string;
};

export type StartAttentionResult =
  | { readonly ok: true; readonly attentionId: string; readonly code: string }
  | { readonly ok: false; readonly error: 'NIVEL_REQUERIDO' };

export type AttentionServiceDeps = {
  readonly unitOfWork: UnitOfWork;
  readonly repository: Pick<AttentionRepository, 'insertNew'>;
  readonly prepareChange: ChangePreparer;
  readonly recordChange: ChangeRecorder;
  readonly ids: IdGenerator;
  readonly clock: Clock;
};

export type AttentionService = {
  // `afterSave` se llama una sola vez, después de confirmar la transacción.
  readonly start: (
    input: StartAttentionInput,
    afterSave?: () => void,
  ) => Promise<StartAttentionResult>;
};

export const createAttentionService = ({
  unitOfWork,
  repository,
  prepareChange,
  recordChange,
  ids,
  clock,
}: AttentionServiceDeps): AttentionService => ({
  start: async ({ level, userId }, afterSave) => {
    if (!isComplexityLevel(level)) {
      return { ok: false, error: 'NIVEL_REQUERIDO' };
    }
    if (userId.trim() === '') {
      // Sin usuario no hay a quién atribuir el registro; no se crea nada.
      throw createAppError('invalid-input', 'There is no user to own the attention');
    }
    const openedAt = clock.now();
    const offsetMin = clock.offsetMinutes();
    const attentionId = ids.uuid();
    const visitId = ids.uuid();
    const eventId = ids.uuid();
    const stateId = ids.uuid();
    const stateChange: VisitStateChange = {
      id: stateId,
      attentionId,
      ord: 1,
      state: 'OPEN',
      occurredAt: openedAt,
      offsetMin,
      userId,
      reason: null,
      continuesAttention: null,
    };
    const records: NewAttentionRecords = {
      attention: newAttention({
        attentionId,
        visitId,
        userId,
        openedAt,
        openedOffsetMin: offsetMin,
      }),
      stateChange,
      startEvent: newStartEvent({
        eventId,
        attentionId,
        userId,
        occurredAt: openedAt,
        offsetMin,
        complexity: level,
      }),
    };
    // La huella se calcula antes: la transacción dura solo lo que tardan las escrituras.
    const change = await prepareChange(records);
    await unitOfWork.run(async (tx) => {
      await repository.insertNew(tx, records);
      await recordChange(tx, change);
    });
    try {
      afterSave?.();
    } catch {
      // Pedir el envío es un favor: la atención ya está guardada y el motor reintenta solo.
    }
    return { ok: true, attentionId, code: attentionCodeOf(attentionId) };
  },
});
