/**
 * Reads what the visible synchronization state of an attention is derived from
 * (its revisions and the status of its queued operations) and derives it. The
 * rule itself is the pure `syncStateOf`; this only gathers the inputs.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { Reader } from '../../../core/database/unit-of-work';
import {
  syncStateOf,
  type SyncStateAttention,
  type SyncStateOperation,
  type SyncVisibleState,
} from '../domain/sync-state';

export type SyncStateSource = {
  // Null si la atención no existe (por ejemplo, ya se eliminó tras confirmarse).
  readonly read: (
    reader: Reader,
    attentionId: string,
  ) => Promise<{
    readonly attention: SyncStateAttention;
    readonly operations: readonly SyncStateOperation[];
  } | null>;
};

export const createSyncStateReader =
  (source: SyncStateSource) =>
  async (
    reader: Reader,
    attentionId: string,
    requiresReauth: boolean,
  ): Promise<SyncVisibleState | null> => {
    const found = await source.read(reader, attentionId);
    return found ? syncStateOf(found.attention, found.operations, requiresReauth) : null;
  };
