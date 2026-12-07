/**
 * Real sync components (store, transactional repository, outcome sink, attention
 * handler, engine) over the SQLite double at the current schema, with a fake
 * server and a movable clock. Used by the engine, scenario and state-machine
 * tests.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { Reader } from '../../src/core/database/unit-of-work';
import { createRetryFailed } from '../../src/features/offline/application/retry-failed';
import { createSyncOutcomeSink } from '../../src/features/offline/application/sync-outcome';
import { processOutbox } from '../../src/features/offline/application/process-outbox';
import { recordChange } from '../../src/features/offline/application/record-change';
import {
  serializeCanonical,
  type AttentionBody,
} from '../../src/features/offline/domain/canonical-body';
import type { RetryPolicy } from '../../src/features/offline/domain/retry-policy';
import { createAttentionSyncHandler } from '../../src/features/offline/infrastructure/attention-sync-handler';
import { createSerializedAccess } from '../../src/features/offline/infrastructure/serialized-access';
import { createSqliteAttentionSyncStore } from '../../src/features/offline/infrastructure/sqlite-attention-sync-store';
import { createSqliteOutboxStore } from '../../src/features/offline/infrastructure/sqlite-outbox-store';
import { createSqliteOutboxTxRepository } from '../../src/features/offline/infrastructure/sqlite-outbox-tx-repository';
import { createSqliteUnitOfWork } from '../../src/features/offline/infrastructure/sqlite-unit-of-work';
import { createFakeHppServer } from './fake-hpp-server';
import { nodeSha256 } from './hpp-contract';
import { sequentialIds } from './offline-fakes';
import { insertAttention, migrateUpTo } from './schema';
import { createSqliteDouble } from './sqlite-double';

export const TEST_POLICY: RetryPolicy = { baseDelayMs: 1_000, maxDelayMs: 8_000, maxAttempts: 3 };

export type AttentionSeed = {
  readonly id: string;
  readonly overrides?: Partial<Record<string, string | number | null>>;
};

const MOMENT = '2026-12-03T15:42:10.123-05:00';

// Cuerpo de la revisión `revision`: cada revisión trae un evento más (siempre es el cuerpo completo).
export const bodyFor = (attentionId: string, revision: number): AttentionBody => ({
  atencion: {
    episodioId: attentionId,
    visitaId: `visit-${attentionId}`,
    abiertoEn: MOMENT,
    cerradoEn: null,
    pasoActual: 'P01',
    estados: [
      {
        id: `${attentionId}-s1`,
        orden: 1,
        estado: 'ABIERTA',
        ocurridoEn: MOMENT,
        motivo: null,
        continuaAtencion: null,
      },
    ],
    eventos: Array.from({ length: revision }, (_unused, index) => ({
      id: `${attentionId}-e${index + 1}`,
      clase: 'HPP_INICIO' as const,
      sucedidoEn: MOMENT,
      parametroVersionId: null,
      contenidoVersionId: null,
      corrigeEventoId: null,
      motivoCorreccion: null,
      inicio: { complejidad: 'BAJA' as const, nacimientoFecha: null, pesoKg: null },
    })),
    auditoria: [],
  },
});

export type OutboxRow = {
  readonly id: string;
  readonly attention_id: string | null;
  readonly status: string;
  readonly payload_revision: number;
  readonly attempts: number;
  readonly idempotency_key: string;
  readonly last_error: string | null;
  readonly next_attempt_at: number;
  readonly last_attempt_at: number | null;
};

export type AttentionRow = {
  readonly attention_id: string;
  readonly visit_state: string;
  readonly local_revision: number;
  readonly synced_revision: number;
  readonly server_version: string | null;
  readonly conflict_server_version: string | null;
  readonly conflict_summary: string | null;
};

export const setupSync = async (
  options: {
    readonly attentions?: readonly AttentionSeed[];
    readonly policy?: RetryPolicy;
    readonly batchSize?: number;
    readonly maxBatches?: number;
  } = {},
) => {
  const { attentions = [{ id: 'a1' }], policy = TEST_POLICY } = options;
  // `diskFull` simula que ya no hay espacio: fallan las escrituras de la cola y de la atención.
  const control = { diskFull: false };
  const double = createSqliteDouble({
    failOn: (sql) =>
      control.diskFull && /INSERT INTO outbox|UPDATE attention|DELETE FROM outbox/.test(sql),
    failMessage: 'database or disk is full',
  });
  const database = await double.open('sync.db');
  await migrateUpTo(database, 3);
  for (const seed of attentions) {
    await insertAttention(database, seed.id, seed.overrides);
  }
  const access = createSerializedAccess(async () => database);
  const unitOfWork = createSqliteUnitOfWork(access);
  const outbox = createSqliteOutboxTxRepository();
  const syncStore = createSqliteAttentionSyncStore();
  const store = createSqliteOutboxStore(access.get);
  const sink = createSyncOutcomeSink({ unitOfWork, outbox, attentions: syncStore });
  const reader = async (): Promise<Reader> => {
    const connection = await access.get();
    return {
      query: (sql, params) => connection.all(sql, params),
      first: (sql, params) => connection.first(sql, params),
    };
  };
  const handler = createAttentionSyncHandler({ reader, attentions: syncStore });
  const clock = { now: 10_000 };
  const now = (): number => clock.now;
  const record = recordChange({
    repository: outbox,
    ids: { uuid: sequentialIds() },
    clock: { now, offsetMinutes: () => -300 },
  });
  const server = createFakeHppServer();
  const onUnauthorized = jest.fn();
  const retryFailed = createRetryFailed({ unitOfWork, outbox, now });

  // Guarda la revisión `revision` de la atención como lo hace un guardado real: sube la revisión
  // local y encola el cuerpo completo en la misma transacción.
  const save = (attentionId: string, revision: number) =>
    unitOfWork.run(async (tx) => {
      await tx.exec('UPDATE attention SET local_revision = ? WHERE attention_id = ?', [
        revision,
        attentionId,
      ]);
      const payload = bodyFor(attentionId, revision);
      return record(tx, {
        entity: 'hpp-attention',
        attentionId,
        operation: revision === 1 ? 'create' : 'update',
        payload,
        payloadRevision: revision,
        fingerprint: await nodeSha256.hex(serializeCanonical(payload)),
      });
    });

  const cycle = (transport = server.transport) =>
    processOutbox({
      store,
      transport,
      handlers: [handler],
      sink,
      onUnauthorized,
      now,
      random: () => 0,
      policy,
      batchSize: options.batchSize ?? 10,
      maxBatches: options.maxBatches ?? 50,
    })();

  const rows = (attentionId?: string): Promise<OutboxRow[]> =>
    database.all<OutboxRow>(
      `SELECT id, attention_id, status, payload_revision, attempts, idempotency_key, last_error,
              next_attempt_at, last_attempt_at
       FROM outbox ${attentionId === undefined ? '' : 'WHERE attention_id = ?'} ORDER BY seq`,
      attentionId === undefined ? [] : [attentionId],
    );

  // Las operaciones de la atención como las ve el motor (objetos de dominio, no filas).
  const entries = (attentionId: string) =>
    unitOfWork.run((tx) => outbox.forAttention(tx, attentionId));

  const attention = (attentionId: string): Promise<AttentionRow | null> =>
    database.first<AttentionRow>(
      `SELECT attention_id, visit_state, local_revision, synced_revision, server_version,
              conflict_server_version, conflict_summary
       FROM attention WHERE attention_id = ?`,
      [attentionId],
    );

  const close = (attentionId: string): Promise<void> =>
    database
      .run(
        "UPDATE attention SET visit_state = 'CLOSED', closed_at = 9000, closed_offset_min = -300 WHERE attention_id = ?",
        [attentionId],
      )
      .then(() => undefined);

  return {
    database,
    control,
    unitOfWork,
    outbox,
    store,
    sink,
    syncStore,
    server,
    clock,
    onUnauthorized,
    retryFailed,
    save,
    cycle,
    rows,
    entries,
    attention,
    close,
  };
};

export type SyncSetup = Awaited<ReturnType<typeof setupSync>>;
