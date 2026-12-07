/**
 * Composition root of the offline feature: local database, unit of work,
 * outbox, sync engine and status channel. It does not know the session: whoever owns it (the
 * authentication feature) passes the transport and the reaction to a
 * definitive 401 on each sync. Nothing is opened at import time.
 *
 * @author Juan David Romero
 * @version 1.3.0
 */

import { randomUUID } from 'expo-crypto';

import type { Reader, Tx, UnitOfWork } from '../../../core/database/unit-of-work';
import { createClock } from '../../../core/runtime/clock';
import { strictSecureStorage } from '../../../core/storage/secure-storage';
import { enqueueOutbox, type EnqueueOutboxInput } from '../application/enqueue-outbox';
import type { EntitySyncHandler } from '../application/entity-sync-handler';
import {
  createOutboxStatusChannel,
  type OutboxStatusListener,
} from '../application/outbox-status-channel';
import type { OutboxTransport } from '../application/outbox-transport';
import { processOutbox, type OutboxCycleResult } from '../application/process-outbox';
import { createRetryFailed } from '../application/retry-failed';
import { createSyncOutcomeSink } from '../application/sync-outcome';
import { createSyncStateReader } from '../application/sync-state-reader';
import {
  recordChange,
  type RecordChangeInput,
  type RecordChangeResult,
} from '../application/record-change';
import { EMPTY_OUTBOX_STATUS, type OutboxEntry, type OutboxStatus } from '../domain/outbox-entry';
import type { SyncVisibleState } from '../domain/sync-state';
import { createDatabaseKeyStore, type DatabaseKeyStore } from './database-key-store';
import { createEntitySyncHandlers, type SyncHandlerFactory } from './entity-sync-handlers';
import { expoSqliteDriver } from './expo-sqlite-driver';
import { createLocalDatabase } from './local-database';
import type { Migration } from './migrations';
import { OFFLINE_MIGRATIONS } from './offline-migrations';
import { createSerializedAccess } from './serialized-access';
import type { SqlDatabase, SqlDriver } from './sql-database';
import { createSqliteAttentionSyncStore } from './sqlite-attention-sync-store';
import { createSqliteOutboxStore } from './sqlite-outbox-store';
import { createSqliteOutboxTxRepository } from './sqlite-outbox-tx-repository';
import { createSqliteSyncStateSource } from './sqlite-sync-state-source';
import { createSqliteUnitOfWork } from './sqlite-unit-of-work';

export type OutboxSyncContext = {
  readonly transport: OutboxTransport;
  readonly onUnauthorized: () => void;
};

export type OfflineServices = {
  readonly enqueue: (input: EnqueueOutboxInput) => Promise<OutboxEntry>;
  readonly countPending: () => Promise<number>;
  // Cierra la conexión, borra la base y su llave. La próxima operación crea una base vacía.
  readonly clearAll: () => Promise<void>;
  // Un solo ciclo a la vez: una llamada durante otro ciclo recibe el resultado del que está en curso.
  readonly sync: (context: OutboxSyncContext) => Promise<OutboxCycleResult>;
  readonly refreshStatus: () => Promise<OutboxStatus>;
  readonly subscribeStatus: (listener: OutboxStatusListener) => () => void;
  readonly currentStatus: () => OutboxStatus;
  // Guardado todo o nada: el registro y su operación pendiente comparten transacción.
  readonly unitOfWork: UnitOfWork;
  // Registra la operación de un cambio dentro de la transacción recibida (coalescencia incluida).
  readonly recordChange: (tx: Tx, input: RecordChangeInput) => Promise<RecordChangeResult>;
  // Conexión para lecturas fuera de una transacción; espera si hay una abierta.
  readonly readDatabase: () => Promise<SqlDatabase>;
  // Lo mismo, pero como lector de solo consulta para las features.
  readonly reader: () => Promise<Reader>;
  // Verdadero una sola vez después de que se creó una base nueva por no poder abrir la anterior.
  readonly takeRecoveryNotice: () => boolean;
  // Reintento manual de las operaciones fallidas (misma llave, 0 intentos); con `attentionId`, solo
  // las de esa atención. Devuelve cuántas volvieron a la cola.
  readonly retryFailed: (attentionId?: string) => Promise<number>;
  // Estado visible de la sincronización de una atención (guardado, pendiente, sincronizado, error o
  // conflicto); `requiresReauth` lo da la sesión. Null si la atención ya no existe.
  readonly syncStateOf: (
    attentionId: string,
    requiresReauth: boolean,
  ) => Promise<SyncVisibleState | null>;
};

export type OfflineServicesDeps = {
  readonly driver: SqlDriver;
  readonly keyStore: DatabaseKeyStore;
  // Lista fija, o una función que los arma con acceso de lectura a la base local.
  readonly handlers: readonly EntitySyncHandler[] | SyncHandlerFactory;
  readonly now: () => number;
  readonly random: () => number;
  readonly newId: () => string;
  readonly migrations?: readonly Migration[];
};

export const createOfflineServices = (deps: OfflineServicesDeps): OfflineServices => {
  const { now, random, newId } = deps;
  let recovered = false;
  const database = createLocalDatabase({
    driver: deps.driver,
    keyStore: deps.keyStore,
    migrations: deps.migrations ?? OFFLINE_MIGRATIONS,
    now,
    onRecovered: () => {
      recovered = true;
    },
  });
  const access = createSerializedAccess(database.get);
  const store = createSqliteOutboxStore(access.get);
  const outboxRepository = createSqliteOutboxTxRepository();
  const attentionSync = createSqliteAttentionSyncStore();
  const unitOfWork = createSqliteUnitOfWork(access);
  const readOnly = async (): Promise<Reader> => {
    const connection = await access.get();
    return {
      query: (sql, params) => connection.all(sql, params),
      first: (sql, params) => connection.first(sql, params),
    };
  };
  const handlers =
    typeof deps.handlers === 'function'
      ? deps.handlers({ reader: readOnly, attentions: attentionSync })
      : deps.handlers;
  const sink = createSyncOutcomeSink({
    unitOfWork,
    outbox: outboxRepository,
    attentions: attentionSync,
  });
  const retryFailedNow = createRetryFailed({ unitOfWork, outbox: outboxRepository, now });
  const readSyncState = createSyncStateReader(createSqliteSyncStateSource());
  const record = recordChange({
    repository: outboxRepository,
    ids: { uuid: newId },
    clock: createClock(now),
  });
  const channel = createOutboxStatusChannel();
  let inFlight: Promise<OutboxCycleResult> | null = null;

  const refreshStatus = async (): Promise<OutboxStatus> => {
    const status = { ...(await store.countByStatus()), isSyncing: inFlight !== null };
    channel.publish(status);
    return status;
  };

  const runCycle = async (context: OutboxSyncContext): Promise<OutboxCycleResult> => {
    channel.publish({ ...channel.current(), isSyncing: true });
    try {
      return await processOutbox({
        ...context,
        store,
        handlers,
        sink,
        now,
        random,
      })();
    } finally {
      inFlight = null;
      // El indicador es informativo: si el conteo falla, no se oculta el resultado del ciclo.
      await refreshStatus().catch(() => undefined);
    }
  };

  const enqueue = async (input: EnqueueOutboxInput): Promise<OutboxEntry> => {
    const entry = await enqueueOutbox({ store, newId, now })(input);
    await refreshStatus().catch(() => undefined);
    return entry;
  };

  return {
    enqueue,
    countPending: store.count,
    clearAll: async () => {
      await database.clearAll();
      channel.publish(EMPTY_OUTBOX_STATUS);
    },
    sync: (context) => {
      inFlight ??= runCycle(context);
      return inFlight;
    },
    refreshStatus,
    subscribeStatus: channel.subscribe,
    currentStatus: channel.current,
    unitOfWork,
    recordChange: record,
    readDatabase: access.get,
    reader: readOnly,
    syncStateOf: async (attentionId, requiresReauth) =>
      readSyncState(await readOnly(), attentionId, requiresReauth),
    retryFailed: async (attentionId) => {
      const retried = await retryFailedNow(attentionId ?? null);
      await refreshStatus().catch(() => undefined);
      return retried;
    },
    takeRecoveryNotice: () => {
      const pending = recovered;
      recovered = false;
      return pending;
    },
  };
};

const memoize = <T>(build: () => T): (() => T) => {
  let cached: { readonly value: T } | null = null;
  return () => {
    cached ??= { value: build() };
    return cached.value;
  };
};

export const getOfflineServices = memoize(() =>
  createOfflineServices({
    driver: expoSqliteDriver,
    // Estricto: con el equipo bloqueado la llave no se lee (falla), así que no se confunde con «llave perdida».
    keyStore: createDatabaseKeyStore(strictSecureStorage),
    handlers: createEntitySyncHandlers,
    now: Date.now,
    random: Math.random,
    newId: randomUUID,
  }),
);
