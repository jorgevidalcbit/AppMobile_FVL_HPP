/**
 * Tests for the outbox rebuild (version 3): rows written by version 1 survive
 * with their order, the new columns have safe defaults, and the partial unique
 * indexes enforce at most one pending, one sending and one failed/conflict
 * operation per attention (I-O1).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  columnsOf,
  insertAttention,
  insertOutboxRow,
  migrateUpTo,
  openAt,
} from '../../../support/schema';

describe('migration v3 · outbox v2', () => {
  it('keeps the rows of version 1 in arrival order and fills the new columns', async () => {
    const database = await openAt(1);
    await insertOutboxRow(database, 'a', { entity: 'note', status: 'pending', attempts: 0 });
    await insertOutboxRow(database, 'b', {
      entity: 'note',
      status: 'failed',
      attempts: 3,
      last_error: 'HTTP 400',
      created_at: 77,
    });
    await insertOutboxRow(database, 'c', { entity: 'note', status: 'sending', attempts: 1 });
    const before = await database.all<Record<string, unknown>>('SELECT * FROM outbox ORDER BY seq');

    expect(await migrateUpTo(database, 3, 9)).toEqual([2, 3]);

    const after = await database.all<Record<string, unknown>>('SELECT * FROM outbox ORDER BY seq');
    expect(after.map((row) => row.id)).toEqual(['a', 'b', 'c']);
    expect(after.map((row) => row.seq)).toEqual(before.map((row) => row.seq));
    expect(after.map((row) => row.status)).toEqual(['pending', 'failed', 'sending']);
    expect(after.map((row) => row.attention_id)).toEqual([null, null, null]);
    expect(after.map((row) => row.payload_revision)).toEqual([1, 1, 1]);
    expect(after.map((row) => row.fingerprint)).toEqual([null, null, null]);
    // Nunca ofrecida al envío (0 intentos) queda vacía; si ya se intentó, toma su fecha de creación.
    expect(after.map((row) => row.last_attempt_at)).toEqual([null, 77, 1]);
    expect(after[1]).toMatchObject({
      attempts: 3,
      last_error: 'HTTP 400',
      idempotency_key: 'key-b',
    });
  });

  it('adds the attention columns and the conflict status', async () => {
    const database = await openAt(3);
    expect(await columnsOf(database, 'outbox')).toEqual(
      expect.arrayContaining([
        'attention_id',
        'payload_revision',
        'fingerprint',
        'last_attempt_at',
      ]),
    );
    await insertOutboxRow(database, 'c1', { status: 'conflict' });
    await expect(insertOutboxRow(database, 'c2', { status: 'unknown' })).rejects.toThrow(/CHECK/);
  });

  it('keeps the ordering index and drops the old table name', async () => {
    const database = await openAt(3);
    const indexes = (
      await database.all<{ readonly name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'outbox'",
      )
    ).map((row) => row.name);
    expect(indexes).toEqual(
      expect.arrayContaining([
        'outbox_status_seq',
        'outbox_one_pending',
        'outbox_one_sending',
        'outbox_one_blocked',
      ]),
    );
    const tables = (
      await database.all<{ readonly name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'outbox%'",
      )
    ).map((row) => row.name);
    expect(tables).toEqual(['outbox']);
  });

  it('allows one pending, one sending and one failed or conflict per attention', async () => {
    const database = await openAt(3);
    await insertAttention(database, 'a1');
    await insertOutboxRow(database, 'p1', { attention_id: 'a1', status: 'pending' });
    await insertOutboxRow(database, 's1', { attention_id: 'a1', status: 'sending' });
    await insertOutboxRow(database, 'f1', { attention_id: 'a1', status: 'failed' });
    await expect(
      insertOutboxRow(database, 'p2', { attention_id: 'a1', status: 'pending' }),
    ).rejects.toThrow(/UNIQUE/);
    await expect(
      insertOutboxRow(database, 's2', { attention_id: 'a1', status: 'sending' }),
    ).rejects.toThrow(/UNIQUE/);
    await expect(
      insertOutboxRow(database, 'c1', { attention_id: 'a1', status: 'conflict' }),
    ).rejects.toThrow(/UNIQUE/);
  });

  it('does not limit entries that belong to no attention, nor other attentions', async () => {
    const database = await openAt(3);
    await insertAttention(database, 'a1');
    await insertAttention(database, 'a2');
    await insertOutboxRow(database, 'n1', { status: 'pending' });
    await insertOutboxRow(database, 'n2', { status: 'pending' });
    await insertOutboxRow(database, 'p1', { attention_id: 'a1', status: 'pending' });
    await insertOutboxRow(database, 'p2', { attention_id: 'a2', status: 'pending' });
    expect(await database.first('SELECT COUNT(*) AS total FROM outbox')).toEqual({ total: 4 });
  });

  it('refuses an operation for an attention that does not exist and cascades deletion', async () => {
    const database = await openAt(3);
    await expect(
      insertOutboxRow(database, 'p0', { attention_id: 'ghost', status: 'pending' }),
    ).rejects.toThrow(/FOREIGN KEY/);
    await insertAttention(database, 'a1');
    await insertOutboxRow(database, 'p1', { attention_id: 'a1', status: 'pending' });
    await database.run("DELETE FROM attention WHERE attention_id = 'a1'");
    expect(await database.first('SELECT COUNT(*) AS total FROM outbox')).toEqual({ total: 0 });
  });

  it('is not applied twice', async () => {
    const database = await openAt(3);
    expect(await migrateUpTo(database, 3)).toEqual([]);
  });
});
