/**
 * Tests for the outcome sink: every result of a send changes the queue and the
 * attention in one transaction, replaying a result is harmless, and a conflict
 * keeps both versions without adopting the server's.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { setupSync } from '../../../support/sync-setup';

const V1 = 'AAAAAAAAAAE=';
const V2 = 'AAAAAAAAAAI=';

const firstEntry = async (s: Awaited<ReturnType<typeof setupSync>>, id = 'a1') => {
  const [entry] = await s.entries(id);
  if (!entry) {
    throw new Error('no entry');
  }
  return entry;
};

describe('sync outcome: sent', () => {
  it('removes the operation and records the version and revision the server confirmed', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    await s.sink.sent(await firstEntry(s), { status: 201, version: V1 });
    expect(await s.rows('a1')).toEqual([]);
    expect(await s.attention('a1')).toMatchObject({ server_version: V1, synced_revision: 1 });
  });

  it('is harmless when the same result is applied again', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    const entry = await firstEntry(s);
    await s.sink.sent(entry, { status: 201, version: V1 });
    await s.sink.sent(entry, { status: 200, version: V1 });
    expect(await s.attention('a1')).toMatchObject({ server_version: V1, synced_revision: 1 });
  });

  it('never lowers the confirmed revision', async () => {
    const s = await setupSync({
      attentions: [{ id: 'a1', overrides: { local_revision: 3, synced_revision: 3 } }],
    });
    await s.save('a1', 3);
    const entry = await firstEntry(s);
    await s.sink.sent({ ...entry, payloadRevision: 1 }, { status: 200, version: V2 });
    expect((await s.attention('a1'))?.synced_revision).toBe(3);
  });

  it('drops an older failed operation: the confirmed body already includes it', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    const failed = await firstEntry(s);
    await s.sink.failed(failed, 'HTTP 422');
    await s.save('a1', 2);
    expect((await s.rows('a1')).map((row) => row.status)).toEqual(['pending']);
    // El reemplazo ya quitó la fallida; la regla también cubre el caso inverso (la fallida quedó atrás).
    await s.database.run(
      `INSERT INTO outbox (id, entity, operation, payload, idempotency_key, status, created_at, next_attempt_at, attention_id, payload_revision)
       VALUES ('old', 'hpp-attention', 'update', '{}', 'old-key', 'failed', 1, 1, 'a1', 1)`,
    );
    const entry = (await s.entries('a1')).find((item) => item.status === 'pending');
    await s.sink.sent(entry ?? failed, { status: 200, version: V2 });
    expect(await s.rows('a1')).toEqual([]);
  });

  it('deletes a closed attention once its last revision is confirmed', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    await s.close('a1');
    await s.sink.sent(await firstEntry(s), { status: 201, version: V1 });
    expect(await s.attention('a1')).toBeNull();
  });

  it('keeps an open attention even when everything is confirmed', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    await s.sink.sent(await firstEntry(s), { status: 201, version: V1 });
    expect(await s.attention('a1')).not.toBeNull();
  });

  it('applies nothing when a step fails: the operation stays and the attention is untouched', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    const entry = await firstEntry(s);
    s.control.diskFull = true;
    await expect(s.sink.sent(entry, { status: 201, version: V1 })).rejects.toThrow();
    s.control.diskFull = false;
    expect(await s.rows('a1')).toHaveLength(1);
    expect(await s.attention('a1')).toMatchObject({ server_version: null, synced_revision: 0 });
  });
});

describe('sync outcome: failed', () => {
  it('marks the operation failed with its reason and keeps the attention data', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    await s.sink.failed(await firstEntry(s), 'HTTP 422: HPP_EVENTO_MODIFICADO');
    expect(await s.rows('a1')).toEqual([
      expect.objectContaining({ status: 'failed', last_error: 'HTTP 422: HPP_EVENTO_MODIFICADO' }),
    ]);
    expect(await s.attention('a1')).toMatchObject({ local_revision: 1, synced_revision: 0 });
  });

  it('keeps one failed operation per attention', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    const first = await firstEntry(s);
    await s.sink.failed(first, 'HTTP 422');
    await s.database.run(
      `INSERT INTO outbox (id, entity, operation, payload, idempotency_key, status, created_at, next_attempt_at, attention_id, payload_revision)
       VALUES ('second', 'hpp-attention', 'update', '{}', 'second-key', 'pending', 2, 2, 'a1', 2)`,
    );
    const second = (await s.entries('a1')).find((entry) => entry.id === 'second');
    await s.sink.failed(second ?? first, 'HTTP 422');
    expect((await s.rows('a1')).map((row) => row.id)).toEqual(['second']);
  });
});

describe('sync outcome: conflict', () => {
  it('keeps the local data, stores what the server reported and does not adopt its version', async () => {
    const s = await setupSync({
      attentions: [{ id: 'a1', overrides: { server_version: V1 } }],
    });
    await s.save('a1', 2);
    await s.sink.conflict(await firstEntry(s), {
      serverVersion: V2,
      summary: '{"eventos":4,"estados":2,"cerrada":false}',
    });
    expect(await s.rows('a1')).toEqual([
      expect.objectContaining({ status: 'conflict', last_error: 'conflict' }),
    ]);
    expect(await s.attention('a1')).toMatchObject({
      local_revision: 2,
      server_version: V1,
      conflict_server_version: V2,
      conflict_summary: '{"eventos":4,"estados":2,"cerrada":false}',
    });
  });

  it('still records the conflict when the server sent no details', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    await s.sink.conflict(await firstEntry(s), { serverVersion: null, summary: null });
    expect(await s.attention('a1')).toMatchObject({
      conflict_server_version: null,
      conflict_summary: '{}',
    });
  });

  it('removes the pending operations of the attention', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    const first = await firstEntry(s);
    await s.store.markSending([first.id], s.clock.now);
    await s.save('a1', 2);
    expect((await s.rows('a1')).map((row) => row.status)).toEqual(['sending', 'pending']);
    await s.sink.conflict({ ...first, status: 'sending' }, { serverVersion: V2, summary: null });
    expect((await s.rows('a1')).map((row) => row.status)).toEqual(['conflict']);
  });
});
