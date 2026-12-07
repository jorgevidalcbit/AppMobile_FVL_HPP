/**
 * Public surface of the offline feature (local database, outbox and sync
 * engine); other features import only from here.
 *
 * @author Juan David Romero
 * @version 1.4.0
 */

export {
  buildAttentionBody,
  fingerprintOf,
  type AttentionBody,
  type AttentionSnapshot,
  type SnapshotAuditEntry,
  type SnapshotMeasurementEvent,
  type SnapshotStartEvent,
  type TextHasher,
} from './domain/canonical-body';
export { ATTENTION_ENTITY } from './domain/sync-contract';
export type { EnqueueOutboxInput } from './application/enqueue-outbox';
export type { EntitySyncHandler, OutboxRequest } from './application/entity-sync-handler';
export type { OutboxCycleResult } from './application/process-outbox';
export type { OutboxTransport } from './application/outbox-transport';
export type { OutboxEntry, OutboxOperation, OutboxStatus } from './domain/outbox-entry';
export { createHttpOutboxTransport } from './infrastructure/http-outbox-transport';
export {
  getOfflineServices,
  type OfflineServices,
  type OutboxSyncContext,
} from './infrastructure/offline-services';
export type { SyncVisibleState } from './domain/sync-state';
export { OutboxStatusPanel } from './presentation/outbox-status-panel';
export { RecoveryNotice } from './presentation/recovery-notice';
export { SyncNotice } from './presentation/sync-notice';
export { SyncStateIndicator } from './presentation/sync-state-indicator';
export { useAttentionSyncState } from './presentation/use-attention-sync-state';
export { useOutboxStatus } from './presentation/use-outbox-status';
