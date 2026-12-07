/**
 * Tests for the attention repository over the SQLite double: saving a new
 * attention with its state and start event, reading it back, listing open
 * ones per user and refusing inconsistent data.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { recordsFor, setupAttentionStore } from '../../../support/attention-fixtures';

describe('sqlite attention repository', () => {
  it('saves and reads back the attention, its first state and its start event', async () => {
    const s = setupAttentionStore();
    const records = recordsFor({ n: 1, complexity: 'MEDIUM_HIGH' });
    await s.save(records);
    const reader = await s.reader();
    expect(await s.repository.find(reader, records.attention.attentionId)).toEqual(
      records.attention,
    );
    expect(await s.repository.stateChangesOf(reader, records.attention.attentionId)).toEqual([
      records.stateChange,
    ]);
    const start = await s.repository.startEventOf(reader, records.attention.attentionId);
    expect(start).toMatchObject({ ...records.startEvent, recordedSeq: 1 });
  });

  it('returns null for an attention or start event that does not exist', async () => {
    const s = setupAttentionStore();
    const reader = await s.reader();
    expect(await s.repository.find(reader, 'nada')).toBeNull();
    expect(await s.repository.startEventOf(reader, 'nada')).toBeNull();
    expect(await s.repository.stateChangesOf(reader, 'nada')).toEqual([]);
  });

  it('lists only the open attentions of the user, newest first, up to the limit', async () => {
    const s = setupAttentionStore();
    await s.save(recordsFor({ n: 1, openedAt: 100 }));
    await s.save(recordsFor({ n: 2, openedAt: 300 }));
    await s.save(recordsFor({ n: 3, openedAt: 200 }));
    await s.save(recordsFor({ n: 4, userId: 'otra', openedAt: 400 }));
    const closed = recordsFor({ n: 5, openedAt: 500 });
    await s.save({
      ...closed,
      attention: {
        ...closed.attention,
        visitState: 'CLOSED',
        closedAt: 600,
        closedOffsetMin: -300,
      },
    });
    const reader = await s.reader();
    const ids = (list: readonly { attentionId: string }[]): string[] =>
      list.map((item) => item.attentionId.slice(0, 8));
    expect(ids(await s.repository.listOpen(reader, 'user-1', 10))).toEqual([
      'a0000002',
      'a0000003',
      'a0000001',
    ]);
    expect(ids(await s.repository.listOpen(reader, 'user-1', 2))).toEqual(['a0000002', 'a0000003']);
    expect(ids(await s.repository.listOpen(reader, 'otra', 10))).toEqual(['a0000004']);
  });

  it('keeps every table empty when the unit fails after the attention was inserted', async () => {
    const s = setupAttentionStore();
    const records = recordsFor({ n: 1 });
    await expect(
      s.services.unitOfWork.run(async (tx) => {
        await s.repository.insertNew(tx, records);
        throw new Error('falla posterior');
      }),
    ).rejects.toBeDefined();
    const reader = await s.reader();
    expect(await s.repository.find(reader, records.attention.attentionId)).toBeNull();
    expect(await reader.first('SELECT COUNT(*) AS total FROM clinical_event')).toEqual({
      total: 0,
    });
  });

  it('refuses a duplicated attention without leaving partial rows', async () => {
    const s = setupAttentionStore();
    await s.save(recordsFor({ n: 1 }));
    await expect(s.save(recordsFor({ n: 1 }))).rejects.toMatchObject({ code: 'storage' });
    const reader = await s.reader();
    expect(await reader.first('SELECT COUNT(*) AS total FROM visit_state_change')).toEqual({
      total: 1,
    });
  });

  it('refuses an inconsistent attention before touching the database', async () => {
    const s = setupAttentionStore();
    const records = recordsFor({ n: 1 });
    await expect(
      s.save({ ...records, attention: { ...records.attention, syncedRevision: 5 } }),
    ).rejects.toMatchObject({ code: 'invalid-input' });
    const reader = await s.reader();
    expect(await reader.first('SELECT COUNT(*) AS total FROM attention')).toEqual({ total: 0 });
  });

  it('reads a conflict kept on the attention', async () => {
    const s = setupAttentionStore();
    const records = recordsFor({ n: 1 });
    await s.save({
      ...records,
      attention: {
        ...records.attention,
        conflict: { serverVersion: 'AAAAAAAAAAI=', summary: 'resumen' },
      },
    });
    const reader = await s.reader();
    expect((await s.repository.find(reader, records.attention.attentionId))?.conflict).toEqual({
      serverVersion: 'AAAAAAAAAAI=',
      summary: 'resumen',
    });
  });

  it('reports a corrupted row as a storage error', async () => {
    const s = setupAttentionStore();
    const records = recordsFor({ n: 1 });
    await s.save(records);
    const database = await s.services.readDatabase();
    await database.exec('PRAGMA ignore_check_constraints = ON');
    await database.run("UPDATE attention SET synced_revision = 9, visit_state = 'OPEN'");
    await database.exec('PRAGMA ignore_check_constraints = OFF');
    await expect(
      s.repository.find(await s.reader(), records.attention.attentionId),
    ).rejects.toMatchObject({ code: 'storage' });
  });
});
