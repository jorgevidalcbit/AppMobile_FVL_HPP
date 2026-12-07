/**
 * Sync handler of the attention: turns the operation saved in the outbox into
 * `PUT /hpp/atenciones/{atencionId}`. The body was built and saved together with
 * the change (canonical body in `payload`); here only the version the app knew
 * is read, at the moment of sending, and put next to it (a body left by an older version of the
 * app gets the empty patient data and audit that the server now requires). It is not part of the
 * fingerprint, so a newer server version never changes the key or the hash of
 * an operation that was already prepared (BR-SYNC-12).
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import type { Reader } from '../../../core/database/unit-of-work';
import type { AttentionSyncStore } from '../application/attention-sync-store';
import type { EntitySyncHandler } from '../application/entity-sync-handler';
import { syncRequestBody, upgradeLegacyBody, type AttentionBody } from '../domain/canonical-body';
import { ATTENTION_ENTITY, attentionSyncPath } from '../domain/sync-contract';

export type AttentionSyncHandlerDeps = {
  readonly reader: () => Promise<Reader>;
  readonly attentions: AttentionSyncStore;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

// El cuerpo guardado es `{ atencion }` y su `episodioId` es la atención de la operación.
const isAttentionBody = (payload: unknown, attentionId: string): payload is AttentionBody =>
  isRecord(payload) &&
  isRecord(payload.atencion) &&
  payload.atencion.episodioId === attentionId &&
  Array.isArray(payload.atencion.estados) &&
  Array.isArray(payload.atencion.eventos);

export const createAttentionSyncHandler = ({
  reader,
  attentions,
}: AttentionSyncHandlerDeps): EntitySyncHandler => ({
  entity: ATTENTION_ENTITY,
  toRequest: async (entry) => {
    const { attentionId, payload } = entry;
    if (attentionId === null || !isAttentionBody(payload, attentionId)) {
      throw new TypeError('The saved body is not an attention');
    }
    const attention = await attentions.read(await reader(), attentionId);
    return {
      method: 'PUT',
      path: attentionSyncPath(attentionId),
      body: syncRequestBody(upgradeLegacyBody(payload), attention?.serverVersion ?? null),
    };
  },
});
