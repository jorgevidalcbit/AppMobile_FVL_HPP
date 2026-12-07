/**
 * Contract to read and update the synchronization data of an attention inside
 * a unit of work: the revision the server confirmed, its version, the conflict
 * it reported, and the deletion of a closed and synchronized attention. It is
 * defined here, in structural terms, so the sync engine does not depend on the
 * clinical feature.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { Reader, Tx } from '../../../core/database/unit-of-work';
import type { ConflictInfo } from '../domain/sync-contract';

export type AttentionSyncRow = {
  readonly attentionId: string;
  // 'OPEN', 'PAUSED', 'RESUMED' o 'CLOSED'.
  readonly visitState: string;
  readonly localRevision: number;
  readonly syncedRevision: number;
  // Base64 de 8 bytes: última versión confirmada por un 200 o 201.
  readonly serverVersion: string | null;
  readonly hasConflict: boolean;
};

export type AttentionSyncStore = {
  readonly read: (reader: Reader, attentionId: string) => Promise<AttentionSyncRow | null>;
  // `serverVersion` ← la versión confirmada; `syncedRevision` sube hasta `revision` y nunca baja.
  readonly markSynced: (
    tx: Tx,
    attentionId: string,
    result: { readonly serverVersion: string; readonly revision: number },
  ) => Promise<void>;
  // Guarda lo que informó el servidor sin adoptarlo; `serverVersion` no cambia.
  readonly markConflict: (tx: Tx, attentionId: string, conflict: ConflictInfo) => Promise<void>;
  // Borra la atención y, por la cascada, sus estados, eventos, detalle y operaciones.
  readonly remove: (tx: Tx, attentionId: string) => Promise<void>;
};
