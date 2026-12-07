/**
 * Tests for the transactional unit of work and the serialized access: commit,
 * rollback, mapping of a full disk, and no statement from another caller
 * running inside an open transaction.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { createSerializedAccess } from '../../../../src/features/offline/infrastructure/serialized-access';
import type { SqlDatabase } from '../../../../src/features/offline/infrastructure/sql-database';
import { createSqliteUnitOfWork } from '../../../../src/features/offline/infrastructure/sqlite-unit-of-work';
import { toStorageError } from '../../../../src/features/offline/infrastructure/storage-errors';
import { createAppError } from '../../../../src/core/errors/app-error';
import { createSqliteDouble } from '../../../support/sqlite-double';

const setup = async (options: Parameters<typeof createSqliteDouble>[0] = {}) => {
  const double = createSqliteDouble(options);
  const database = await double.open('uow.db');
  await database.exec('CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT)');
  const access = createSerializedAccess(async () => database);
  return { database, access, uow: createSqliteUnitOfWork(access), double };
};

const total = async (database: SqlDatabase): Promise<number> =>
  (await database.first<{ total: number }>('SELECT COUNT(*) AS total FROM t'))?.total ?? 0;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

describe('createSqliteUnitOfWork', () => {
  it('commits everything the work wrote and returns its result', async () => {
    const s = await setup();
    const result = await s.uow.run(async (tx) => {
      await tx.exec('INSERT INTO t (v) VALUES (?)', ['a']);
      await tx.exec('INSERT INTO t (v) VALUES (?)', ['b']);
      return (await tx.first<{ total: number }>('SELECT COUNT(*) AS total FROM t'))?.total;
    });
    expect(result).toBe(2);
    expect(await total(s.database)).toBe(2);
    expect(s.double.statements).toContain('BEGIN IMMEDIATE');
    expect(s.double.statements).toContain('COMMIT');
  });

  it('exposes query with parameters inside the transaction', async () => {
    const s = await setup();
    await s.uow.run(async (tx) => {
      await tx.exec('INSERT INTO t (v) VALUES (?)', ['x']);
      expect(await tx.query('SELECT v FROM t WHERE v = ?', ['x'])).toEqual([{ v: 'x' }]);
      expect(await tx.first('SELECT v FROM t WHERE v = ?', ['nada'])).toBeNull();
    });
  });

  it('rolls everything back when the work fails and keeps the application error', async () => {
    const s = await setup();
    const failure = createAppError('invalid-input', 'nivel requerido');
    await expect(
      s.uow.run(async (tx) => {
        await tx.exec('INSERT INTO t (v) VALUES (?)', ['a']);
        throw failure;
      }),
    ).rejects.toBe(failure);
    expect(await total(s.database)).toBe(0);
    expect(s.double.statements).toContain('ROLLBACK');
  });

  it('reports a generic storage error without the engine message when the work throws', async () => {
    const s = await setup();
    await expect(
      s.uow.run(async () => {
        throw new Error("UNIQUE failed: INSERT ... 'Maria Perez'");
      }),
    ).rejects.toMatchObject({ code: 'storage', message: 'Local storage failed' });
  });

  it('maps a full disk to storage-full and leaves nothing behind', async () => {
    const s = await setup({
      failOn: (sql) => sql === 'COMMIT',
      failMessage: 'database or disk is full',
    });
    await expect(
      s.uow.run(async (tx) => {
        await tx.exec('INSERT INTO t (v) VALUES (?)', ['a']);
      }),
    ).rejects.toMatchObject({ code: 'storage-full', message: 'Not enough space to save' });
    expect(await total(s.database)).toBe(0);
  });

  it('survives a failing ROLLBACK and still reports the original error', async () => {
    const s = await setup({ failOn: (sql) => sql === 'ROLLBACK' });
    await expect(
      s.uow.run(async () => {
        throw createAppError('conflict', 'x');
      }),
    ).rejects.toMatchObject({ code: 'conflict' });
  });

  it('reports a failure to begin as a storage error', async () => {
    const s = await setup({ failOn: (sql) => sql === 'BEGIN IMMEDIATE' });
    await expect(s.uow.run(async () => 1)).rejects.toMatchObject({ code: 'storage' });
  });

  it('runs concurrent units one after the other, never interleaved', async () => {
    const s = await setup();
    const order: string[] = [];
    const unit = (name: string) =>
      s.uow.run(async (tx) => {
        order.push(`${name}:start`);
        await tx.exec('INSERT INTO t (v) VALUES (?)', [name]);
        await sleep(5);
        order.push(`${name}:end`);
      });
    await Promise.all([unit('a'), unit('b'), unit('c')]);
    expect(order).toEqual(['a:start', 'a:end', 'b:start', 'b:end', 'c:start', 'c:end']);
    expect(await total(s.database)).toBe(3);
  });

  it('keeps a loose statement of another caller out of an open transaction', async () => {
    const s = await setup();
    const loose = await s.access.get();
    const events: string[] = [];
    const unit = s.uow.run(async (tx) => {
      await tx.exec('INSERT INTO t (v) VALUES (?)', ['dentro']);
      await sleep(10);
      events.push('commit-pending');
      throw createAppError('conflict', 'revertir');
    });
    // Se emite mientras la transacción está abierta: debe esperar y verla ya revertida.
    await sleep(2);
    const seen = loose.first<{ total: number }>('SELECT COUNT(*) AS total FROM t').then((row) => {
      events.push('loose-read');
      return row?.total;
    });
    await expect(unit).rejects.toBeDefined();
    expect(await seen).toBe(0);
    expect(events).toEqual(['commit-pending', 'loose-read']);
  });

  it('continues with the next unit after a failed one', async () => {
    const s = await setup();
    await expect(
      s.uow.run(async () => {
        throw new Error('x');
      }),
    ).rejects.toBeDefined();
    await s.uow.run(async (tx) => tx.exec('INSERT INTO t (v) VALUES (?)', ['ok']));
    expect(await total(s.database)).toBe(1);
  });
});

describe('createSerializedAccess', () => {
  it('forwards every kind of statement', async () => {
    const s = await setup();
    const database = await s.access.get();
    await database.exec('CREATE TABLE u (a INTEGER)');
    expect(await database.run('INSERT INTO u (a) VALUES (?)', [1])).toEqual({ changes: 1 });
    expect(await database.all('SELECT a FROM u')).toEqual([{ a: 1 }]);
    expect(await database.first('SELECT a FROM u')).toEqual({ a: 1 });
    await database.close();
  });

  it('refuses a raw transaction: they go through the unit of work', async () => {
    const s = await setup();
    const database = await s.access.get();
    await expect(database.transaction(async () => undefined)).rejects.toMatchObject({
      code: 'storage',
    });
  });

  it('keeps working after a failed statement', async () => {
    const s = await setup();
    const database = await s.access.get();
    await expect(database.exec('SELECT * FROM missing')).rejects.toBeDefined();
    expect(await database.first('SELECT 1 AS one')).toEqual({ one: 1 });
  });
});

describe('toStorageError', () => {
  it.each([
    ['database or disk is full', 'storage-full'],
    ['SQLITE_FULL: write failed', 'storage-full'],
    ['no space left on device', 'storage-full'],
    ['file is not a database', 'storage'],
  ])('classifies "%s" as %s', (message, code) => {
    expect(toStorageError(new Error(message)).code).toBe(code);
  });

  it('classifies anything that is not an Error as storage and keeps application errors', () => {
    expect(toStorageError('texto').code).toBe('storage');
    const own = createAppError('conflict', 'x');
    expect(toStorageError(own)).toBe(own);
  });
});
