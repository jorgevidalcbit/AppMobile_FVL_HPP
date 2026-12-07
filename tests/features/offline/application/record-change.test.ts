/**
 * Tests for `recordChange`: the coalescence table (nothing queued, pending,
 * sending, failed, conflict), idempotency by revision and input validation,
 * over the real transactional repository on the SQLite double.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { setupChanges } from '../../../support/change-setup';

describe('recordChange', () => {
  it('queues the first change as a pending operation with its own key and attempts at zero', async () => {
    const s = await setupChanges();
    const result = await s.save(s.change(1));
    expect(result).toMatchObject({ kind: 'queued', replaced: 0 });
    expect(await s.rows()).toEqual([
      expect.objectContaining({ status: 'pending', payload_revision: 1, attempts: 0 }),
    ]);
  });

  it('stores the whole body, the fingerprint and no attempt timestamp', async () => {
    const s = await setupChanges();
    await s.save(s.change(1, { payload: { nivel: 'LOW', nota: "con 'comillas'" } }));
    const stored = await s.database.first<Record<string, unknown>>(
      'SELECT payload, fingerprint, last_attempt_at, operation, entity, created_at, next_attempt_at FROM outbox',
    );
    expect(stored).toEqual({
      payload: JSON.stringify({ nivel: 'LOW', nota: "con 'comillas'" }),
      fingerprint: 'fp-1',
      last_attempt_at: null,
      operation: 'create',
      entity: 'hpp-attention',
      created_at: 5_000,
      next_attempt_at: 5_000,
    });
  });

  it('replaces a pending operation never offered to the network, with a new key and attempts at zero', async () => {
    const s = await setupChanges();
    await s.save(s.change(1));
    const before = (await s.rows())[0];
    const result = await s.save(s.change(2));
    expect(result).toMatchObject({ kind: 'queued', replaced: 1 });
    const after = await s.rows();
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({
      status: 'pending',
      payload_revision: 2,
      attempts: 0,
      last_attempt_at: null,
    });
    expect(after[0]?.idempotency_key).not.toBe(before?.idempotency_key);
  });

  it('keeps with its key a pending operation already offered to the network and queues the new one after it', async () => {
    const s = await setupChanges();
    await s.save(s.change(1));
    // Se ofreció al envío y la respuesta no volvió: pudo haber llegado al servidor.
    await s.database.run("UPDATE outbox SET last_attempt_at = 4000, last_error = 'HTTP 503'");
    const before = (await s.rows())[0];
    const result = await s.save(s.change(2));
    expect(result).toMatchObject({ kind: 'queued', replaced: 0 });
    const after = await s.rows();
    expect(after.map((row) => [row.status, row.payload_revision])).toEqual([
      ['sending', 1],
      ['pending', 2],
    ]);
    expect(after[0]?.idempotency_key).toBe(before?.idempotency_key);
    expect(after[1]?.idempotency_key).not.toBe(before?.idempotency_key);
  });

  it('keeps a failed operation whose attempts ran out and queues the new one behind it', async () => {
    const s = await setupChanges();
    await s.save(s.change(1));
    await s.database.run(
      "UPDATE outbox SET status = 'failed', last_error = 'max-attempts: HTTP 503'",
    );
    const before = (await s.rows())[0];
    const result = await s.save(s.change(2));
    expect(result).toMatchObject({ kind: 'queued', replaced: 0 });
    const after = await s.rows();
    expect(after.map((row) => [row.status, row.payload_revision])).toEqual([
      ['failed', 1],
      ['pending', 2],
    ]);
    expect(after[0]?.idempotency_key).toBe(before?.idempotency_key);
  });

  it('still replaces a failed operation that the server answered definitively', async () => {
    const s = await setupChanges();
    await s.save(s.change(1));
    await s.database.run("UPDATE outbox SET status = 'failed', last_error = 'HTTP 422'");
    expect(await s.save(s.change(2))).toMatchObject({ kind: 'queued', replaced: 1 });
    expect((await s.rows()).map((row) => [row.status, row.payload_revision])).toEqual([
      ['pending', 2],
    ]);
  });

  it('replaces the second pending operation again, because it was never offered', async () => {
    const s = await setupChanges();
    await s.save(s.change(1));
    await s.database.run('UPDATE outbox SET last_attempt_at = 4000');
    await s.save(s.change(2));
    await s.save(s.change(3));
    expect((await s.rows()).map((row) => [row.status, row.payload_revision])).toEqual([
      ['sending', 1],
      ['pending', 3],
    ]);
  });

  it('adds a second pending operation when the previous one is being sent', async () => {
    const s = await setupChanges();
    await s.save(s.change(1));
    await s.database.run("UPDATE outbox SET status = 'sending'");
    const result = await s.save(s.change(2));
    expect(result).toMatchObject({ kind: 'queued', replaced: 0 });
    expect((await s.rows()).map((row) => [row.status, row.payload_revision])).toEqual([
      ['sending', 1],
      ['pending', 2],
    ]);
  });

  it('replaces only the pending one when another is being sent', async () => {
    const s = await setupChanges();
    await s.save(s.change(1));
    await s.database.run("UPDATE outbox SET status = 'sending'");
    await s.save(s.change(2));
    await s.save(s.change(3));
    expect((await s.rows()).map((row) => [row.status, row.payload_revision])).toEqual([
      ['sending', 1],
      ['pending', 3],
    ]);
  });

  it('replaces a failed operation: the newer body carries the whole state', async () => {
    const s = await setupChanges();
    await s.save(s.change(1));
    await s.database.run("UPDATE outbox SET status = 'failed', last_error = 'HTTP 422'");
    const result = await s.save(s.change(2));
    expect(result).toMatchObject({ kind: 'queued', replaced: 1 });
    expect((await s.rows()).map((row) => [row.status, row.payload_revision])).toEqual([
      ['pending', 2],
    ]);
  });

  it('replaces both a failed and a pending operation', async () => {
    const s = await setupChanges();
    await s.save(s.change(1));
    await s.database.run("UPDATE outbox SET status = 'sending'");
    await s.save(s.change(2));
    await s.database.run("UPDATE outbox SET status = 'failed' WHERE status = 'sending'");
    const result = await s.save(s.change(3));
    expect(result).toMatchObject({ kind: 'queued', replaced: 2 });
    expect((await s.rows()).map((row) => [row.status, row.payload_revision])).toEqual([
      ['pending', 3],
    ]);
  });

  it('queues nothing while an operation is in conflict', async () => {
    const s = await setupChanges();
    await s.save(s.change(1));
    await s.database.run("UPDATE outbox SET status = 'conflict'");
    expect(await s.save(s.change(2))).toEqual({ kind: 'blocked-by-conflict' });
    expect((await s.rows()).map((row) => [row.status, row.payload_revision])).toEqual([
      ['conflict', 1],
    ]);
  });

  it('does not duplicate when the same revision is registered again', async () => {
    const s = await setupChanges();
    await s.save(s.change(1));
    const [first] = await s.rows();
    const again = await s.save(s.change(1));
    expect(again.kind).toBe('unchanged');
    expect(await s.rows()).toEqual([first]);
    await s.database.run("UPDATE outbox SET status = 'sending'");
    expect((await s.save(s.change(1))).kind).toBe('unchanged');
    expect(await s.rows()).toHaveLength(1);
  });

  it('refuses a revision older than the queued one', async () => {
    const s = await setupChanges();
    await s.save(s.change(3));
    await expect(s.save(s.change(2))).rejects.toMatchObject({ code: 'invalid-input' });
    expect(await s.rows()).toHaveLength(1);
  });

  it.each([
    ['an empty entity', { entity: ' ' }],
    ['an empty attention id', { attentionId: '' }],
    ['a revision of zero', { payloadRevision: 0 }],
    ['a fractional revision', { payloadRevision: 1.5 }],
    ['an empty fingerprint', { fingerprint: '' }],
  ])('refuses %s without queueing anything', async (_label, overrides) => {
    const s = await setupChanges();
    await expect(s.save(s.change(1, overrides))).rejects.toMatchObject({ code: 'invalid-input' });
    expect(await s.rows()).toEqual([]);
  });

  it('keeps the operations of different attentions apart', async () => {
    const s = await setupChanges(['a1', 'a2']);
    await s.save(s.change(1));
    await s.save(s.change(1, { attentionId: 'a2' }));
    await s.save(s.change(2, { attentionId: 'a2' }));
    expect(await s.rows('a1')).toHaveLength(1);
    expect((await s.rows('a2')).map((row) => row.payload_revision)).toEqual([2]);
  });

  it('rolls the operation back together with the record when the unit fails afterwards', async () => {
    const s = await setupChanges();
    await expect(
      s.uow.run(async (tx) => {
        await s.repository.insert(tx, {
          id: 'x',
          entity: 'hpp-attention',
          operation: 'create',
          payload: {},
          idempotencyKey: 'k-x',
          status: 'pending',
          attempts: 0,
          lastError: null,
          createdAt: 1,
          nextAttemptAt: 1,
          attentionId: 'a1',
          payloadRevision: 1,
          fingerprint: 'fp',
          lastAttemptAt: null,
        });
        throw new Error('falla posterior');
      }),
    ).rejects.toBeDefined();
    expect(await s.rows()).toEqual([]);
  });
});
