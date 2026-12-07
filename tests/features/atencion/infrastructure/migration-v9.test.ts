/**
 * Tests for the steps A-B-C migration (version 9, HU-14): the table of the treatment events, its
 * constraints (item, route only for the misoprostol, number only for medicines, at most 200 per
 * attention), that an event is immutable and goes with its attention, that a void must point at an
 * active record of the same attention, item, route and number, that no identity of the patient and
 * no dose is stored, and the upgrade of a database that already holds attentions.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { MAX_TREATMENT_EVENTS, TREATMENT_ITEMS } from '../../../../src/features/atencion/domain';
import { runMigrations } from '../../../../src/features/offline/infrastructure/migrations';
import { OFFLINE_MIGRATIONS } from '../../../../src/features/offline/infrastructure/offline-migrations';
import { columnsOf, insertAttention, migrateUpTo, openAt } from '../../../support/schema';
import { createSqliteDouble } from '../../../support/sqlite-double';

type Database = Awaited<ReturnType<typeof openAt>>;
type Row = Record<string, string | number | null>;

const IDENTITY_WORDS =
  /name|nombre|document|documento|cedula|identif|phone|telefono|celular|number|numero|email|correo|address|direccion|patient|paciente|dose|dosis|mg|ml/i;

const insertTreatment = async (
  database: Database,
  eventId: string,
  extra: Row = {},
  attentionId = 'a1',
): Promise<void> => {
  const row = {
    event_id: eventId,
    attention_id: attentionId,
    occurred_at: 1_000,
    offset_min: -300,
    user_id: 'user-1',
    item: 'AIRWAY',
    ...extra,
  };
  const columns = Object.keys(row);
  await database.run(
    `INSERT INTO treatment_event (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
    Object.values(row),
  );
};

const outcome = (work: Promise<unknown>): Promise<'accepted' | 'rejected'> =>
  work.then(
    () => 'accepted',
    () => 'rejected',
  );

const withAttention = async (): Promise<Database> => {
  const database = await openAt(9);
  await insertAttention(database, 'a1');
  return database;
};

describe('migration 9 · registration', () => {
  it('is the last migration, is recorded when applied and is idempotent', async () => {
    expect(OFFLINE_MIGRATIONS.map((migration) => migration.version).at(-1)).toBe(9);
    const database = await openAt(9);
    expect(await database.first('SELECT name FROM schema_migrations WHERE version = 9')).toEqual({
      name: 'abc-treatment',
    });
    expect(await runMigrations(database, OFFLINE_MIGRATIONS, () => 10)).toEqual([]);
  });

  it('stores no identity of the patient and no dose', async () => {
    const database = await openAt(9);
    const columns = await columnsOf(database, 'treatment_event');
    expect(columns).toEqual([
      'recorded_seq',
      'event_id',
      'attention_id',
      'occurred_at',
      'offset_min',
      'user_id',
      'item',
      'route',
      'ordinal',
      'corrects_event_id',
    ]);
    expect(columns.filter((column) => IDENTITY_WORDS.test(column))).toEqual([]);
  });
});

describe('migration 9 · constraints', () => {
  it('accepts the ten items and nothing else', async () => {
    const database = await withAttention();
    for (const item of TREATMENT_ITEMS) {
      const medicine = ['OXYTOCIN', 'METHYLERGONOVINE', 'MISOPROSTOL', 'TRANEXAMIC_ACID'].includes(
        item,
      );
      expect(
        await outcome(
          insertTreatment(database, `e-${item}`, {
            item,
            route: item === 'MISOPROSTOL' ? 'SUBLINGUAL' : null,
            ordinal: medicine ? 1 : null,
          }),
        ),
      ).toBe('accepted');
    }
    expect(await outcome(insertTreatment(database, 'bad', { item: 'OTHER' }))).toBe('rejected');
    expect(await outcome(insertTreatment(database, 'null', { item: null }))).toBe('rejected');
  });

  it('asks for the route only for the misoprostol, and only the two routes', async () => {
    const database = await withAttention();
    const misoprostol = { item: 'MISOPROSTOL', ordinal: 1 };
    expect(await outcome(insertTreatment(database, 'm1', misoprostol))).toBe('rejected');
    expect(await outcome(insertTreatment(database, 'm2', { ...misoprostol, route: 'ORAL' }))).toBe(
      'rejected',
    );
    expect(
      await outcome(insertTreatment(database, 'm3', { ...misoprostol, route: 'INTRARRECTAL' })),
    ).toBe('accepted');
    expect(await outcome(insertTreatment(database, 'o1', { route: 'SUBLINGUAL' }))).toBe(
      'rejected',
    );
  });

  it('asks for the number only for medicines, from 1 to 200', async () => {
    const database = await withAttention();
    expect(await outcome(insertTreatment(database, 's1', { ordinal: 1 }))).toBe('rejected');
    expect(await outcome(insertTreatment(database, 'm1', { item: 'OXYTOCIN' }))).toBe('rejected');
    expect(await outcome(insertTreatment(database, 'm2', { item: 'OXYTOCIN', ordinal: 0 }))).toBe(
      'rejected',
    );
    expect(await outcome(insertTreatment(database, 'm3', { item: 'OXYTOCIN', ordinal: 201 }))).toBe(
      'rejected',
    );
    expect(await outcome(insertTreatment(database, 'm4', { item: 'OXYTOCIN', ordinal: 2 }))).toBe(
      'accepted',
    );
  });

  it('requires an existing attention (foreign keys) and a unique event id', async () => {
    const database = await withAttention();
    await database.run('PRAGMA foreign_keys = ON');
    expect(await outcome(insertTreatment(database, 'e1', {}, 'nobody'))).toBe('rejected');
    await insertTreatment(database, 'e1');
    expect(await outcome(insertTreatment(database, 'e1'))).toBe('rejected');
  });

  it('admits at most 200 events per attention, and each attention has its own count', async () => {
    const database = await withAttention();
    await insertAttention(database, 'a2');
    for (let index = 0; index < MAX_TREATMENT_EVENTS; index += 1) {
      await insertTreatment(database, `e${index}`, {
        item: 'OXYTOCIN',
        ordinal: (index % 200) + 1,
      });
    }
    expect(await outcome(insertTreatment(database, 'over'))).toBe('rejected');
    expect(await database.first('SELECT COUNT(*) AS total FROM treatment_event')).toEqual({
      total: MAX_TREATMENT_EVENTS,
    });
    expect(await outcome(insertTreatment(database, 'other', {}, 'a2'))).toBe('accepted');
  });

  it('keeps the order of insertion', async () => {
    const database = await withAttention();
    await insertTreatment(database, 'e1', { occurred_at: 5_000 });
    await insertTreatment(database, 'e2', { item: 'VENTILATION', occurred_at: 1_000 });
    const rows = await database.all<{ event_id: string }>(
      'SELECT event_id FROM treatment_event ORDER BY recorded_seq',
    );
    expect(rows.map((row) => row.event_id)).toEqual(['e1', 'e2']);
  });
});

describe('migration 9 · voids', () => {
  const dose = { item: 'MISOPROSTOL', route: 'SUBLINGUAL', ordinal: 1 };

  it('accepts a void of an active record with the same item, route and number', async () => {
    const database = await withAttention();
    await insertTreatment(database, 'e1', dose);
    expect(
      await outcome(insertTreatment(database, 'v1', { ...dose, corrects_event_id: 'e1' })),
    ).toBe('accepted');
  });

  it('rejects a void of another item, route or number, or of nothing', async () => {
    const database = await withAttention();
    await insertTreatment(database, 'e1', dose);
    expect(
      await outcome(
        insertTreatment(database, 'v1', {
          ...dose,
          route: 'INTRARRECTAL',
          corrects_event_id: 'e1',
        }),
      ),
    ).toBe('rejected');
    expect(
      await outcome(
        insertTreatment(database, 'v2', { ...dose, ordinal: 2, corrects_event_id: 'e1' }),
      ),
    ).toBe('rejected');
    expect(
      await outcome(insertTreatment(database, 'v3', { item: 'AIRWAY', corrects_event_id: 'e1' })),
    ).toBe('rejected');
    expect(
      await outcome(insertTreatment(database, 'v4', { ...dose, corrects_event_id: 'nope' })),
    ).toBe('rejected');
  });

  it('rejects a second void of the same record, a void of a void, and a void that points at itself', async () => {
    const database = await withAttention();
    await insertTreatment(database, 'e1', dose);
    await insertTreatment(database, 'v1', { ...dose, corrects_event_id: 'e1' });
    expect(
      await outcome(insertTreatment(database, 'v2', { ...dose, corrects_event_id: 'e1' })),
    ).toBe('rejected');
    expect(
      await outcome(insertTreatment(database, 'v3', { ...dose, corrects_event_id: 'v1' })),
    ).toBe('rejected');
    expect(
      await outcome(insertTreatment(database, 'v4', { ...dose, corrects_event_id: 'v4' })),
    ).toBe('rejected');
  });

  it('rejects a void of a record of another attention', async () => {
    const database = await withAttention();
    await insertAttention(database, 'a2');
    await insertTreatment(database, 'e1', dose, 'a2');
    expect(
      await outcome(insertTreatment(database, 'v1', { ...dose, corrects_event_id: 'e1' })),
    ).toBe('rejected');
  });
});

describe('migration 9 · immutability and cascade', () => {
  it('never edits an event', async () => {
    const database = await withAttention();
    await insertTreatment(database, 'e1');
    await expect(database.run("UPDATE treatment_event SET item = 'VENTILATION'")).rejects.toThrow(
      'immutable',
    );
  });

  it('removes the events with their attention', async () => {
    const database = await withAttention();
    await database.run('PRAGMA foreign_keys = ON');
    await insertTreatment(database, 'e1');
    await database.run("DELETE FROM attention WHERE attention_id = 'a1'");
    expect(await database.first('SELECT COUNT(*) AS total FROM treatment_event')).toEqual({
      total: 0,
    });
  });
});

describe('migration 9 · upgrade of an existing database', () => {
  it('keeps the attentions, and the new table is empty', async () => {
    const database = await createSqliteDouble().open('upgrade9.db');
    await migrateUpTo(database, 8);
    await insertAttention(database, 'a1', { current_step: 'P07', local_revision: 5 });
    expect(await runMigrations(database, OFFLINE_MIGRATIONS, () => 9)).toEqual([9]);
    expect(await database.first('SELECT current_step, local_revision FROM attention')).toEqual({
      current_step: 'P07',
      local_revision: 5,
    });
    expect(await database.first('SELECT COUNT(*) AS total FROM treatment_event')).toEqual({
      total: 0,
    });
    await insertTreatment(database, 'e1');
  });
});
