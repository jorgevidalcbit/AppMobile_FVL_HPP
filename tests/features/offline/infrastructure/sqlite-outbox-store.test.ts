/**
 * Tests for the outbox store over the SQLite double: bounded reads, due prefix
 * in arrival order, status changes and counts.
 *
 * @author Juan David Romero
 * @version 1.2.0
 */

import {
  NON_ATTENTION_FIELDS,
  type OutboxEntry,
} from '../../../../src/features/offline/domain/outbox-entry';
import { runMigrations } from '../../../../src/features/offline/infrastructure/migrations';
import { OFFLINE_MIGRATIONS } from '../../../../src/features/offline/infrastructure/offline-migrations';
import type { SqlDatabase } from '../../../../src/features/offline/infrastructure/sql-database';
import { createSqliteOutboxStore } from '../../../../src/features/offline/infrastructure/sqlite-outbox-store';
import { insertAttention } from '../../../support/schema';
import { createSqliteDouble } from '../../../support/sqlite-double';

const entry = (n: number, overrides: Partial<OutboxEntry> = {}): OutboxEntry => ({
  id: `id-${n}`,
  entity: 'note',
  operation: 'create',
  payload: { n, text: "con 'comillas'" },
  idempotencyKey: `key-${n}`,
  status: 'pending',
  attempts: 0,
  lastError: null,
  // El reloj puede ir hacia atrás: el orden no debe depender de createdAt.
  createdAt: 1_000 - n,
  nextAttemptAt: 0,
  ...NON_ATTENTION_FIELDS,
  ...overrides,
});

const setup = async () => {
  const double = createSqliteDouble();
  const database = await double.open('outbox.db');
  await runMigrations(database, OFFLINE_MIGRATIONS, () => 1);
  return { database, store: createSqliteOutboxStore(async () => database) };
};

describe('createSqliteOutboxStore', () => {
  it('round-trips an entry and returns due entries in arrival order with a limit', async () => {
    const { store } = await setup();
    for (const n of [1, 2, 3]) {
      await store.enqueue(entry(n));
    }
    const due = await store.peekDue(10, 2);
    expect(due).toEqual([entry(1), entry(2)]);
  });

  it('stops at the first entry still waiting for its retry', async () => {
    const { store } = await setup();
    await store.enqueue(entry(1));
    await store.enqueue(entry(2, { nextAttemptAt: 500 }));
    await store.enqueue(entry(3));
    expect((await store.peekDue(100, 10)).map((item) => item.id)).toEqual(['id-1']);
    expect((await store.peekDue(500, 10)).map((item) => item.id)).toEqual(['id-1', 'id-2', 'id-3']);
  });

  it('moves entries through sending, retry, failed and sent, and counts them', async () => {
    const { store } = await setup();
    for (const n of [1, 2, 3, 4]) {
      await store.enqueue(entry(n));
    }
    await store.markSending([], 500);
    await store.markSending(['id-1', 'id-2'], 500);
    await store.markFailed('id-3', 'HTTP 422');
    expect(await store.countByStatus()).toEqual({ pending: 1, sending: 2, failed: 1, conflict: 0 });
    // Lo que quedó en `sending` de un ciclo interrumpido se vuelve a ofrecer (misma llave), antes que lo nuevo.
    expect((await store.peekDue(10, 10)).map((item) => item.id)).toEqual(['id-1', 'id-2', 'id-4']);

    await store.markSent('id-1');
    await store.releaseSending();
    await store.scheduleRetry('id-2', { attempts: 2, nextAttemptAt: 50, lastError: 'HTTP 503' });
    expect(await store.count()).toBe(3);
    expect(await store.peekDue(10, 10)).toEqual([]);
    expect(await store.peekDue(50, 10)).toEqual([
      // La última vez que se ofreció al envío queda registrada (la usa el estado visible).
      entry(2, { attempts: 2, nextAttemptAt: 50, lastError: 'HTTP 503', lastAttemptAt: 500 }),
      entry(4),
    ]);
  });

  it('counts zero on an empty outbox', async () => {
    const { store } = await setup();
    expect(await store.count()).toBe(0);
    expect(await store.countByStatus()).toEqual({
      pending: 0,
      sending: 0,
      failed: 0,
      conflict: 0,
    });
  });

  it('rejects a duplicated idempotency key', async () => {
    const { store } = await setup();
    await store.enqueue(entry(1));
    await expect(store.enqueue(entry(2, { idempotencyKey: 'key-1' }))).rejects.toMatchObject({
      code: 'storage',
    });
  });

  it('hands an unreadable payload to the handler as null', async () => {
    const { database, store } = await setup();
    await store.enqueue(entry(1));
    await database.run("UPDATE outbox SET payload = '{roto'");
    expect((await store.peekDue(10, 1))[0]?.payload).toBeNull();
  });

  it('reports a corrupted row as a storage error', async () => {
    const corrupted: SqlDatabase = {
      exec: async () => undefined,
      run: async () => ({ changes: 0 }),
      first: async () => null,
      transaction: async (task) => task(),
      close: async () => undefined,
      all: async <T>(): Promise<T[]> =>
        [{ id: '1', operation: 'upsert', status: 'pending', next_attempt_at: 0 }] as T[],
    };
    const store = createSqliteOutboxStore(async () => corrupted);
    await expect(store.peekDue(10, 1)).rejects.toMatchObject({ code: 'storage' });
  });

  it('reports storage when the database cannot be opened', async () => {
    const store = createSqliteOutboxStore(async () => {
      throw new Error('no database');
    });
    await expect(store.count()).rejects.toMatchObject({ code: 'storage' });
  });
});

describe('createSqliteOutboxStore: operations of the same attention', () => {
  const forAttention = (n: number, attentionId: string, overrides: Partial<OutboxEntry> = {}) =>
    entry(n, { entity: 'hpp-attention', attentionId, payloadRevision: n, ...overrides });

  const setupAttentions = async () => {
    const { database, store } = await setup();
    await insertAttention(database, 'a1');
    await insertAttention(database, 'a2');
    return { database, store };
  };

  const status = async (database: SqlDatabase, id: string): Promise<string | undefined> =>
    (await database.first<{ status: string }>('SELECT status FROM outbox WHERE id = ?', [id]))
      ?.status;

  it('offers only the oldest operation of each attention', async () => {
    const { store } = await setupAttentions();
    await store.enqueue(forAttention(1, 'a1'));
    await store.markSending(['id-1'], 500);
    await store.enqueue(forAttention(2, 'a1'));
    await store.enqueue(forAttention(3, 'a2'));
    expect((await store.peekDue(10, 10)).map((item) => item.id)).toEqual(['id-1', 'id-3']);
  });

  it('keeps an operation in sending while a newer one of its attention is pending', async () => {
    const { database, store } = await setupAttentions();
    await store.enqueue(forAttention(1, 'a1'));
    await store.markSending(['id-1'], 500);
    await store.enqueue(forAttention(2, 'a1'));

    // Soltarlo a `pending` rompería «una pending por atención»: sigue pendiente de reenvío con su llave.
    await store.releaseSending();
    expect(await status(database, 'id-1')).toBe('sending');
    await store.scheduleRetry('id-1', { attempts: 1, nextAttemptAt: 50, lastError: 'HTTP 503' });
    expect(await status(database, 'id-1')).toBe('sending');
    expect(await status(database, 'id-2')).toBe('pending');
    expect((await store.peekDue(10, 10)).map((item) => item.id)).toEqual([]);
    expect((await store.peekDue(50, 10)).map((item) => item.id)).toEqual(['id-1']);
  });

  it('does not offer what comes after a failed operation whose attempts ran out', async () => {
    const { database, store } = await setupAttentions();
    await store.enqueue(forAttention(1, 'a1'));
    await store.markFailed('id-1', 'max-attempts: HTTP 503');
    await store.enqueue(forAttention(2, 'a1'));
    await store.enqueue(forAttention(3, 'a2'));
    // La de a1 espera el reintento manual (pudo haberse aplicado); la de a2 no se ve afectada.
    expect((await store.peekDue(10, 10)).map((item) => item.id)).toEqual(['id-3']);

    // Una fallida por una respuesta definitiva no bloquea: lo nuevo trae todo el cuerpo.
    await database.run("UPDATE outbox SET last_error = 'HTTP 422' WHERE id = 'id-1'");
    expect((await store.peekDue(10, 10)).map((item) => item.id)).toEqual(['id-2', 'id-3']);
  });

  it('releases to pending when there is no newer pending operation', async () => {
    const { database, store } = await setupAttentions();
    await store.enqueue(forAttention(1, 'a1'));
    await store.markSending(['id-1'], 500);
    await store.releaseSending();
    expect(await status(database, 'id-1')).toBe('pending');
    await store.markSending(['id-1'], 600);
    await store.scheduleRetry('id-1', { attempts: 1, nextAttemptAt: 50, lastError: 'HTTP 503' });
    expect(await status(database, 'id-1')).toBe('pending');
  });
});
