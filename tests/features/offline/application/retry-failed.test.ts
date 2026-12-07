/**
 * Tests for the manual retry of failed operations: back to pending with 0
 * attempts, due now and the same idempotency key; scoped to one attention when
 * asked; conflicts are never touched.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { setupSync } from '../../../support/sync-setup';

const failFirst = async (s: Awaited<ReturnType<typeof setupSync>>, id: string) => {
  const [entry] = await s.entries(id);
  if (!entry) {
    throw new Error('no entry');
  }
  await s.sink.failed(entry, 'HTTP 422');
  return entry;
};

describe('retry of failed operations', () => {
  it('returns the operation to pending with zero attempts, due now and the same key', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    const failed = await failFirst(s, 'a1');
    await s.database.run('UPDATE outbox SET attempts = 5, next_attempt_at = 99999');
    s.clock.now = 20_000;
    expect(await s.retryFailed('a1')).toBe(1);
    expect(await s.rows('a1')).toEqual([
      expect.objectContaining({
        status: 'pending',
        attempts: 0,
        last_error: null,
        next_attempt_at: 20_000,
        idempotency_key: failed.idempotencyKey,
      }),
    ]);
  });

  it('retries every failed operation when no attention is given, and only that attention otherwise', async () => {
    const s = await setupSync({ attentions: [{ id: 'a1' }, { id: 'a2' }] });
    await s.save('a1', 1);
    await s.save('a2', 1);
    await failFirst(s, 'a1');
    await failFirst(s, 'a2');
    expect(await s.retryFailed('a2')).toBe(1);
    expect((await s.rows('a1'))[0]?.status).toBe('failed');
    expect((await s.rows('a2'))[0]?.status).toBe('pending');
    expect(await s.retryFailed(null)).toBe(1);
    expect((await s.rows('a1'))[0]?.status).toBe('pending');
  });

  it('never touches a conflict', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    const [entry] = await s.entries('a1');
    await s.sink.conflict(entry!, { serverVersion: null, summary: null });
    expect(await s.retryFailed('a1')).toBe(0);
    expect((await s.rows('a1'))[0]?.status).toBe('conflict');
  });

  it('discards a failed operation when a newer pending one of the attention already carries the whole body', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    await failFirst(s, 'a1');
    await s.database.run(
      `INSERT INTO outbox (id, entity, operation, payload, idempotency_key, status, created_at, next_attempt_at, attention_id, payload_revision)
       VALUES ('newer', 'hpp-attention', 'update', '{}', 'newer-key', 'pending', 5, 5, 'a1', 2)`,
    );
    expect(await s.retryFailed('a1')).toBe(0);
    expect((await s.rows('a1')).map((row) => row.id)).toEqual(['newer']);
  });

  it('keeps with its key a failed operation whose attempts ran out, ahead of the newer pending one', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    const [entry] = await s.entries('a1');
    await s.sink.failed(entry!, 'max-attempts: HTTP 503');
    await s.save('a1', 2);
    expect(await s.retryFailed('a1')).toBe(1);
    expect(await s.rows('a1')).toEqual([
      expect.objectContaining({
        status: 'sending',
        attempts: 0,
        last_error: null,
        idempotency_key: entry?.idempotencyKey,
      }),
      expect.objectContaining({ status: 'pending', payload_revision: 2 }),
    ]);
  });

  it('does nothing when there is nothing failed', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    expect(await s.retryFailed(null)).toBe(0);
    expect((await s.rows('a1'))[0]?.status).toBe('pending');
  });

  it('is sent by the next cycle with the same key', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    const failed = await failFirst(s, 'a1');
    await s.retryFailed('a1');
    expect(await s.cycle()).toMatchObject({ sent: 1 });
    expect(s.server.calls[0]?.key).toBe(failed.idempotencyKey);
  });
});
