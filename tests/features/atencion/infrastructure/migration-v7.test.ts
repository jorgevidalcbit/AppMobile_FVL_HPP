/**
 * Tests for the stopwatch device-state migration (version 7, HU-12): the four tables, their
 * constraints (one delivery per milestone, a clock shift that is never zero, a known source, a short
 * setting), the cascade when an attention disappears, the upgrade of a database that already holds
 * earlier data, and that none of it can hold an identity of the patient (BR-DB-05).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { runMigrations } from '../../../../src/features/offline/infrastructure/migrations';
import { OFFLINE_MIGRATIONS } from '../../../../src/features/offline/infrastructure/offline-migrations';
import { columnsOf, insertAttention, migrateUpTo, openAt } from '../../../support/schema';
import { createSqliteDouble } from '../../../support/sqlite-double';

const IDENTITY_WORDS =
  /name|nombre|document|documento|cedula|identif|phone|telefono|celular|email|correo|address|direccion|patient|paciente/i;

type Database = Awaited<ReturnType<typeof openAt>>;

const run = (database: Database, sql: string, params: (string | number | null)[] = []) =>
  database.run(sql, params);

describe('migration 7 · stopwatch device state', () => {
  it('is registered, is recorded when applied and is idempotent (versions 8 and 9 come after it)', async () => {
    expect(OFFLINE_MIGRATIONS.map((migration) => migration.version)).toContain(7);
    const database = await openAt(9);
    expect(await database.first('SELECT name FROM schema_migrations WHERE version = 7')).toEqual({
      name: 'stopwatch-device-state',
    });
    expect(await runMigrations(database, OFFLINE_MIGRATIONS, () => 10)).toEqual([]);
  });

  it('creates the four tables', async () => {
    const database = await openAt(7);
    expect(await columnsOf(database, 'attention_timer')).toEqual([
      'attention_id',
      'last_seen_at',
      'permission_notice_at',
    ]);
    expect(await columnsOf(database, 'attention_milestone')).toEqual([
      'attention_id',
      'minute',
      'delivered_at',
    ]);
    expect(await columnsOf(database, 'attention_clock_change')).toEqual([
      'change_id',
      'attention_id',
      'detected_at',
      'shift_ms',
      'source',
    ]);
    expect(await columnsOf(database, 'device_setting')).toEqual(['key', 'value']);
  });

  it('has no column that could hold the identity of the patient', async () => {
    const database = await openAt(7);
    for (const table of [
      'attention_timer',
      'attention_milestone',
      'attention_clock_change',
      'device_setting',
    ]) {
      for (const column of await columnsOf(database, table)) {
        expect(column).not.toMatch(IDENTITY_WORDS);
      }
    }
  });

  it('delivers a milestone at most once per attention', async () => {
    const database = await openAt(7);
    await insertAttention(database, 'a1');
    await insertAttention(database, 'a2');
    await run(database, 'INSERT INTO attention_milestone VALUES (?, ?, ?)', ['a1', 5, 100]);
    await expect(
      run(database, 'INSERT INTO attention_milestone VALUES (?, ?, ?)', ['a1', 5, 200]),
    ).rejects.toThrow();
    await run(database, 'INSERT INTO attention_milestone VALUES (?, ?, ?)', ['a2', 5, 200]);
    await run(database, 'INSERT INTO attention_milestone VALUES (?, ?, ?)', ['a1', 10, 300]);
  });

  it.each([0, -5, 1441])('refuses the milestone minute %i', async (minute) => {
    const database = await openAt(7);
    await insertAttention(database, 'a1');
    await expect(
      run(database, 'INSERT INTO attention_milestone VALUES (?, ?, ?)', ['a1', minute, 100]),
    ).rejects.toThrow();
  });

  it('refuses a milestone of an attention that does not exist', async () => {
    const database = await openAt(7);
    await run(database, 'PRAGMA foreign_keys = ON');
    await expect(
      run(database, 'INSERT INTO attention_milestone VALUES (?, ?, ?)', ['nope', 5, 100]),
    ).rejects.toThrow();
  });

  it('records clock changes with a signed shift that is never zero and a known source', async () => {
    const database = await openAt(7);
    await insertAttention(database, 'a1');
    const insert = (id: string, shift: number, source: string) =>
      run(database, 'INSERT INTO attention_clock_change VALUES (?, ?, ?, ?, ?)', [
        id,
        'a1',
        1_000,
        shift,
        source,
      ]);
    await insert('c1', 600_000, 'RUNTIME');
    await insert('c2', -180_000, 'REOPEN');
    await expect(insert('c3', 0, 'RUNTIME')).rejects.toThrow();
    await expect(insert('c4', 5, 'MANUAL')).rejects.toThrow();
    await expect(insert('c1', 7, 'RUNTIME')).rejects.toThrow();
  });

  it('keeps one timer per attention and a short setting per key', async () => {
    const database = await openAt(7);
    await insertAttention(database, 'a1');
    await run(database, 'INSERT INTO attention_timer (attention_id, last_seen_at) VALUES (?, ?)', [
      'a1',
      5,
    ]);
    await expect(
      run(database, 'INSERT INTO attention_timer (attention_id) VALUES (?)', ['a1']),
    ).rejects.toThrow();
    await run(database, 'INSERT INTO device_setting VALUES (?, ?)', ['alert_preferences', '{}']);
    await expect(
      run(database, 'INSERT INTO device_setting VALUES (?, ?)', ['alert_preferences', '{}']),
    ).rejects.toThrow();
    await expect(
      run(database, 'INSERT INTO device_setting VALUES (?, ?)', ['', 'x']),
    ).rejects.toThrow();
    await expect(
      run(database, 'INSERT INTO device_setting VALUES (?, ?)', ['clave', 'x'.repeat(513)]),
    ).rejects.toThrow();
    await expect(
      run(database, 'INSERT INTO device_setting VALUES (?, ?)', ['k'.repeat(65), 'x']),
    ).rejects.toThrow();
  });

  it('removes the device state of an attention with the attention', async () => {
    const database = await openAt(7);
    await run(database, 'PRAGMA foreign_keys = ON');
    await insertAttention(database, 'a1');
    await run(database, 'INSERT INTO attention_milestone VALUES (?, ?, ?)', ['a1', 5, 100]);
    await run(database, 'INSERT INTO attention_timer (attention_id) VALUES (?)', ['a1']);
    await run(database, 'INSERT INTO attention_clock_change VALUES (?, ?, ?, ?, ?)', [
      'c1',
      'a1',
      1,
      9,
      'RUNTIME',
    ]);
    await run(database, 'DELETE FROM attention WHERE attention_id = ?', ['a1']);
    for (const table of ['attention_milestone', 'attention_timer', 'attention_clock_change']) {
      expect(
        (await database.first<{ total: number }>(`SELECT COUNT(*) AS total FROM ${table}`))?.total,
      ).toBe(0);
    }
  });

  it('upgrades a database that already holds attentions and keeps them', async () => {
    const double = createSqliteDouble();
    const database = await double.open('upgrade.db');
    await migrateUpTo(database, 6);
    await insertAttention(database, 'a1');
    const applied = await runMigrations(database, OFFLINE_MIGRATIONS, () => 9);
    expect(applied).toContain(7);
    expect(
      (await database.first<{ total: number }>('SELECT COUNT(*) AS total FROM attention'))?.total,
    ).toBe(1);
    await run(database, 'INSERT INTO attention_milestone VALUES (?, ?, ?)', ['a1', 5, 100]);
  });
});
