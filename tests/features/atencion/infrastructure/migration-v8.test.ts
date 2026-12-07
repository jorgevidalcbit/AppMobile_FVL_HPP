/**
 * Tests for the Hospital Padrino contact migration (version 8, HU-13): the table of the contacts, its
 * constraints (reason, at most 50 per attention), that a contact is immutable and goes with its
 * attention, that no identity of the patient and no phone number is stored, and the upgrade of a
 * database that already holds attentions and events.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { MAX_CONTACT_EVENTS } from '../../../../src/features/atencion/domain';
import { runMigrations } from '../../../../src/features/offline/infrastructure/migrations';
import { OFFLINE_MIGRATIONS } from '../../../../src/features/offline/infrastructure/offline-migrations';
import { columnsOf, insertAttention, migrateUpTo, openAt } from '../../../support/schema';
import { createSqliteDouble } from '../../../support/sqlite-double';

type Database = Awaited<ReturnType<typeof openAt>>;
type Row = Record<string, string | number | null>;

const IDENTITY_WORDS =
  /name|nombre|document|documento|cedula|identif|phone|telefono|celular|number|numero|email|correo|address|direccion|patient|paciente/i;

const insertContact = async (
  database: Database,
  eventId: string,
  attentionId = 'a1',
  extra: Row = {},
): Promise<void> => {
  const row = {
    event_id: eventId,
    attention_id: attentionId,
    occurred_at: 1_000,
    offset_min: -300,
    user_id: 'user-1',
    reason: 'HPP_CONFIRMATION',
    ...extra,
  };
  const columns = Object.keys(row);
  await database.run(
    `INSERT INTO contact_event (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
    Object.values(row),
  );
};

const outcome = (work: Promise<unknown>): Promise<'accepted' | 'rejected'> =>
  work.then(
    () => 'accepted',
    () => 'rejected',
  );

const withAttention = async (): Promise<Database> => {
  const database = await openAt(8);
  await insertAttention(database, 'a1');
  return database;
};

describe('migration 8 · registration', () => {
  it('is registered, is recorded when applied and is idempotent (version 9 comes after it)', async () => {
    expect(OFFLINE_MIGRATIONS.map((migration) => migration.version)).toContain(8);
    const database = await openAt(9);
    expect(await database.first('SELECT name FROM schema_migrations WHERE version = 8')).toEqual({
      name: 'padrino-contact',
    });
    expect(await runMigrations(database, OFFLINE_MIGRATIONS, () => 10)).toEqual([]);
  });

  it('stores no identity of the patient and no phone number', async () => {
    const database = await openAt(8);
    const columns = await columnsOf(database, 'contact_event');
    expect(columns).toEqual([
      'recorded_seq',
      'event_id',
      'attention_id',
      'occurred_at',
      'offset_min',
      'user_id',
      'reason',
    ]);
    expect(columns.filter((column) => IDENTITY_WORDS.test(column))).toEqual([]);
  });
});

describe('migration 8 · constraints', () => {
  it('accepts both reasons and nothing else', async () => {
    const database = await withAttention();
    expect(await outcome(insertContact(database, 'c1'))).toBe('accepted');
    expect(await outcome(insertContact(database, 'c2', 'a1', { reason: 'STAGE' }))).toBe(
      'accepted',
    );
    expect(await outcome(insertContact(database, 'c3', 'a1', { reason: 'OTHER' }))).toBe(
      'rejected',
    );
    expect(await outcome(insertContact(database, 'c4', 'a1', { reason: null }))).toBe('rejected');
  });

  it('requires an existing attention (foreign keys) and a unique event id', async () => {
    const database = await withAttention();
    await database.run('PRAGMA foreign_keys = ON');
    expect(await outcome(insertContact(database, 'c1', 'nobody'))).toBe('rejected');
    await insertContact(database, 'c1');
    expect(await outcome(insertContact(database, 'c1'))).toBe('rejected');
  });

  it('allows several contacts of the same attention with the same hour (CA-13.5)', async () => {
    const database = await withAttention();
    await insertContact(database, 'c1');
    expect(await outcome(insertContact(database, 'c2'))).toBe('accepted');
  });

  it('admits at most 50 contacts per attention, and each attention has its own count', async () => {
    const database = await withAttention();
    await insertAttention(database, 'a2');
    for (let index = 0; index < MAX_CONTACT_EVENTS; index += 1) {
      await insertContact(database, `c${index}`);
    }
    expect(await outcome(insertContact(database, 'over'))).toBe('rejected');
    expect(await database.first('SELECT COUNT(*) AS total FROM contact_event')).toEqual({
      total: MAX_CONTACT_EVENTS,
    });
    expect(await outcome(insertContact(database, 'other', 'a2'))).toBe('accepted');
  });

  it('keeps the order of insertion', async () => {
    const database = await withAttention();
    await insertContact(database, 'c1', 'a1', { occurred_at: 5_000 });
    await insertContact(database, 'c2', 'a1', { occurred_at: 1_000 });
    const rows = await database.all<{ event_id: string }>(
      'SELECT event_id FROM contact_event ORDER BY recorded_seq',
    );
    expect(rows.map((row) => row.event_id)).toEqual(['c1', 'c2']);
  });
});

describe('migration 8 · immutability and cascade', () => {
  it('never edits a contact', async () => {
    const database = await withAttention();
    await insertContact(database, 'c1');
    await expect(database.run("UPDATE contact_event SET reason = 'STAGE'")).rejects.toThrow(
      'immutable',
    );
  });

  it('removes the contacts with their attention', async () => {
    const database = await withAttention();
    await database.run('PRAGMA foreign_keys = ON');
    await insertContact(database, 'c1');
    await database.run("DELETE FROM attention WHERE attention_id = 'a1'");
    expect(await database.first('SELECT COUNT(*) AS total FROM contact_event')).toEqual({
      total: 0,
    });
  });
});

describe('migration 8 · upgrade of an existing database', () => {
  it('keeps the attentions and their events, and the new table is empty', async () => {
    const database = await createSqliteDouble().open('upgrade8.db');
    await migrateUpTo(database, 7);
    await insertAttention(database, 'a1', { current_step: 'P07', local_revision: 5 });
    expect(await runMigrations(database, OFFLINE_MIGRATIONS, () => 8)).toEqual([8, 9]);
    expect(await database.first('SELECT current_step, local_revision FROM attention')).toEqual({
      current_step: 'P07',
      local_revision: 5,
    });
    expect(await database.first('SELECT COUNT(*) AS total FROM contact_event')).toEqual({
      total: 0,
    });
    await insertContact(database, 'c1');
  });
});
