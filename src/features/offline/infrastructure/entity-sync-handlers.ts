/**
 * Single place where features register how their entities reach the backend.
 * An entry of an unregistered entity is kept as 'failed' (no-handler), never
 * lost. Handlers that need to read the local database receive a reader.
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

import type { Reader } from '../../../core/database/unit-of-work';
import type { AttentionSyncStore } from '../application/attention-sync-store';
import type { EntitySyncHandler } from '../application/entity-sync-handler';
import { createAttentionSyncHandler } from './attention-sync-handler';

export type SyncHandlerContext = {
  readonly reader: () => Promise<Reader>;
  readonly attentions: AttentionSyncStore;
};

export type SyncHandlerFactory = (context: SyncHandlerContext) => readonly EntitySyncHandler[];

export const createEntitySyncHandlers: SyncHandlerFactory = (context) => [
  createAttentionSyncHandler(context),
];
