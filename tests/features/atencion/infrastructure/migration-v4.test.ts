/**
 * Tests for the patient-data and audit migration (version 4): the two columns of the start detail,
 * the linear chain of corrections, the audit table with its constraints, its immutability, its
 * cascade, and the upgrade of a database that already holds HU-01 data.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { runMigrations } from '../../../../src/features/offline/infrastructure/migrations';
import { OFFLINE_MIGRATIONS } from '../../../../src/features/offline/infrastructure/offline-migrations';
import { columnsOf, insertAttention, migrateUpTo, openAt } from '../../../support/schema';
import { createSqliteDouble } from '../../../support/sqlite-double';

type Database = Awaited<ReturnType<typeof openAt>>;

const IDENTITY_WORDS =
  /name|nombre|document|documento|cedula|identif|phone|telefono|celular|email|correo|address|direccion|patient|paciente/i;

const insertEvent = async (
  database: Database,
  eventId: string,
  attentionId: string,
  extra: Record<string, string | number | null> = {},
): Promise<void> => {
  const row = {
    event_id: eventId,
    attention_id: attentionId,
    class: 'HPP_INICIO',
    occurred_at: 1_000,
    offset_min: -300,
    user_id: 'user-1',
    ...extra,
  };
  const columns = Object.keys(row);
  await database.run(
    `INSERT INTO clinical_event (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
    Object.values(row),
  );
};

const insertStart = async (
  database: Database,
  eventId: string,
  birthDate: string | null = null,
  weight: number | null = null,
): Promise<void> => {
  await database.run(
    "INSERT INTO event_start (event_id, complexity, birth_date, weight_tenths_kg) VALUES (?, 'LOW', ?, ?)",
    [eventId, birthDate, weight],
  );
};

const insertAudit = async (
  database: Database,
  auditId: string,
  extra: Record<string, string | number | null> = {},
): Promise<void> => {
  const row = {
    audit_id: auditId,
    attention_id: 'a1',
    event_id: 'e2',
    field: 'WEIGHT_KG',
    previous_value: null,
    new_value: '65.0',
    occurred_at: 2_000,
    offset_min: -300,
    user_id: 'user-1',
    ...extra,
  };
  const columns = Object.keys(row);
  await database.run(
    `INSERT INTO audit_entry (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
    Object.values(row),
  );
};

// Atención con su evento original y una corrección, lista para auditar.
const withChain = async (): Promise<Database> => {
  const database = await openAt(4);
  await insertAttention(database, 'a1');
  await insertEvent(database, 'e1', 'a1');
  await insertStart(database, 'e1');
  await insertEvent(database, 'e2', 'a1', {
    corrects_event_id: 'e1',
    correction_reason: 'DATOS_INICIALES',
  });
  await insertStart(database, 'e2', '1994-03-07', 655);
  return database;
};

describe('migration v4 · patient data and audit', () => {
  it('is registered after version 3 and recorded when applied', async () => {
    // Las versiones ya publicadas no se editan: las nuevas se agregan al final.
    expect(OFFLINE_MIGRATIONS.map((migration) => migration.version).slice(0, 4)).toEqual([
      1, 2, 3, 4,
    ]);
    const database = await openAt(4);
    expect(await database.first('SELECT MAX(version) AS version FROM schema_migrations')).toEqual({
      version: 4,
    });
    expect(await database.first('SELECT name FROM schema_migrations WHERE version = 4')).toEqual({
      name: 'patient-data-and-audit',
    });
  });

  it('adds the date of birth and the weight to the start detail', async () => {
    const database = await openAt(4);
    expect(await columnsOf(database, 'event_start')).toEqual(
      expect.arrayContaining(['event_id', 'complexity', 'birth_date', 'weight_tenths_kg']),
    );
  });

  it('upgrades a database with HU-01 data: the rows stay and the new columns are empty', async () => {
    const database = await createSqliteDouble().open('upgrade.db');
    await migrateUpTo(database, 3);
    await insertAttention(database, 'a1', { current_step: 'P01', local_revision: 1 });
    await insertEvent(database, 'e1', 'a1');
    await database.run(
      "INSERT INTO event_start (event_id, complexity) VALUES ('e1', 'MEDIUM_HIGH')",
    );
    expect(
      await runMigrations(
        database,
        OFFLINE_MIGRATIONS.filter((migration) => migration.version <= 4),
        () => 5,
      ),
    ).toEqual([4]);
    expect(
      await database.first(
        'SELECT event_id, complexity, birth_date, weight_tenths_kg FROM event_start',
      ),
    ).toEqual({
      event_id: 'e1',
      complexity: 'MEDIUM_HIGH',
      birth_date: null,
      weight_tenths_kg: null,
    });
    expect(await database.first('SELECT current_step, local_revision FROM attention')).toEqual({
      current_step: 'P01',
      local_revision: 1,
    });
    expect(await database.first('SELECT COUNT(*) AS total FROM audit_entry')).toEqual({ total: 0 });
  });

  it('is idempotent: opening again applies nothing', async () => {
    const database = await openAt(4);
    expect(
      await runMigrations(
        database,
        OFFLINE_MIGRATIONS.filter((migration) => migration.version <= 4),
        () => 9,
      ),
    ).toEqual([]);
  });
});

// Una atención propia con su evento original y una corrección cuyo detalle se intenta guardar.
const tryCorrection = async (
  database: Database,
  n: number,
  birthDate: string | null,
  weight: number | null,
): Promise<'accepted' | 'rejected'> => {
  await insertAttention(database, `att${n.toString()}`, { visit_id: `visit-${n.toString()}` });
  await insertEvent(database, `orig${n.toString()}`, `att${n.toString()}`);
  await insertStart(database, `orig${n.toString()}`);
  await insertEvent(database, `corr${n.toString()}`, `att${n.toString()}`, {
    corrects_event_id: `orig${n.toString()}`,
    correction_reason: 'DATOS_INICIALES',
  });
  return insertStart(database, `corr${n.toString()}`, birthDate, weight).then(
    () => 'accepted',
    () => 'rejected',
  );
};

describe('migration v4 · start detail constraints', () => {
  it('accepts a date as YYYY-MM-DD and an empty one, and rejects any other text', async () => {
    const database = await openAt(4);
    expect(await tryCorrection(database, 0, '1994-03-07', null)).toBe('accepted');
    expect(await tryCorrection(database, 1, null, null)).toBe('accepted');
    for (const [index, text] of [
      '1994-3-7',
      '07/03/1994',
      'abc',
      '',
      '1994-03-07x',
      '19940307',
    ].entries()) {
      expect([text, await tryCorrection(database, index + 2, text, null)]).toEqual([
        text,
        'rejected',
      ]);
    }
  });

  it('accepts the weight from 1 to 5000 tenths and rejects 0, 5001 and negatives', async () => {
    const database = await openAt(4);
    for (const [index, weight] of [1, 300, 5000, null].entries()) {
      expect([weight, await tryCorrection(database, index, null, weight)]).toEqual([
        weight,
        'accepted',
      ]);
    }
    for (const [index, weight] of [0, 5001, -1].entries()) {
      expect([weight, await tryCorrection(database, index + 10, null, weight)]).toEqual([
        weight,
        'rejected',
      ]);
    }
  });

  it('keeps the start detail immutable, the new columns included', async () => {
    const database = await withChain();
    await expect(
      database.run("UPDATE event_start SET birth_date = '2000-01-01' WHERE event_id = 'e2'"),
    ).rejects.toThrow(/immutable/);
    await expect(
      database.run("UPDATE event_start SET weight_tenths_kg = 700 WHERE event_id = 'e2'"),
    ).rejects.toThrow(/immutable/);
  });

  it('lets an event be corrected only once: the chain is linear', async () => {
    const database = await withChain();
    await expect(
      insertEvent(database, 'e3', 'a1', {
        corrects_event_id: 'e1',
        correction_reason: 'bifurcación',
      }),
    ).rejects.toThrow(/UNIQUE/);
    await insertEvent(database, 'e4', 'a1', {
      corrects_event_id: 'e2',
      correction_reason: 'CAMBIO_DE_DATOS',
    });
  });

  it('does not limit the corrections of other classes of event', async () => {
    const database = await withChain();
    await insertEvent(database, 'm1', 'a1', { class: 'HPP_MEDICION' });
    await insertEvent(database, 'm2', 'a1', {
      class: 'HPP_MEDICION',
      corrects_event_id: 'm1',
      correction_reason: 'x',
    });
    await insertEvent(database, 'm3', 'a1', {
      class: 'HPP_MEDICION',
      corrects_event_id: 'm1',
      correction_reason: 'y',
    });
  });

  it('keeps one uncorrected start event per attention', async () => {
    const database = await withChain();
    await expect(insertEvent(database, 'e9', 'a1')).rejects.toThrow(/UNIQUE/);
  });
});

describe('migration v4 · audit table', () => {
  it('has no column for the name, document, phone or any identity of the patient', async () => {
    const database = await openAt(4);
    for (const column of await columnsOf(database, 'audit_entry')) {
      expect([column, IDENTITY_WORDS.test(column)]).toEqual([column, false]);
    }
  });

  it('saves an entry and keeps the order of insertion in recorded_seq', async () => {
    const database = await withChain();
    await insertAudit(database, 'z-last', { field: 'WEIGHT_KG', occurred_at: 1 });
    await insertAudit(database, 'a-first', {
      field: 'BIRTH_DATE',
      new_value: '1994-03-07',
      occurred_at: 9_999,
    });
    const rows = await database.all<{ audit_id: string; recorded_seq: number }>(
      'SELECT audit_id, recorded_seq FROM audit_entry ORDER BY recorded_seq',
    );
    expect(rows.map((row) => row.audit_id)).toEqual(['z-last', 'a-first']);
    expect(rows[0]!.recorded_seq).toBeLessThan(rows[1]!.recorded_seq);
  });

  it('only accepts the two audited fields', async () => {
    const database = await withChain();
    await expect(insertAudit(database, 'x1', { field: 'NAME' })).rejects.toThrow(/CHECK/);
    await expect(insertAudit(database, 'x2', { field: 'PESO_KG' })).rejects.toThrow(/CHECK/);
    await insertAudit(database, 'x3', { field: 'BIRTH_DATE', new_value: '1994-03-07' });
  });

  it('refuses an entry whose previous and new value are the same, or both empty', async () => {
    const database = await withChain();
    await expect(
      insertAudit(database, 'x1', { previous_value: '65.0', new_value: '65.0' }),
    ).rejects.toThrow(/CHECK/);
    await expect(
      insertAudit(database, 'x2', { previous_value: null, new_value: null }),
    ).rejects.toThrow(/CHECK/);
    await insertAudit(database, 'x3', { previous_value: '65.0', new_value: null });
    await insertAudit(database, 'x4', { previous_value: null, new_value: '70.0' });
  });

  it('refuses values longer than 40 characters', async () => {
    const database = await withChain();
    await expect(insertAudit(database, 'x1', { new_value: 'x'.repeat(41) })).rejects.toThrow(
      /CHECK/,
    );
    await expect(
      insertAudit(database, 'x2', { previous_value: 'x'.repeat(41), new_value: 'y' }),
    ).rejects.toThrow(/CHECK/);
    await insertAudit(database, 'x3', { new_value: 'x'.repeat(40) });
  });

  it('refuses a repeated audit id, an unknown attention and an unknown event', async () => {
    const database = await withChain();
    await insertAudit(database, 'x1');
    await expect(insertAudit(database, 'x1', { new_value: '70.0' })).rejects.toThrow(/UNIQUE/);
    await expect(insertAudit(database, 'x2', { attention_id: 'ghost' })).rejects.toThrow(
      /FOREIGN KEY/,
    );
    await expect(insertAudit(database, 'x3', { event_id: 'ghost' })).rejects.toThrow(/FOREIGN KEY/);
  });

  it('never lets an entry be edited (E-07)', async () => {
    const database = await withChain();
    await insertAudit(database, 'x1');
    await expect(
      database.run("UPDATE audit_entry SET new_value = '99.9' WHERE audit_id = 'x1'"),
    ).rejects.toThrow(/immutable/);
    await expect(
      database.run("UPDATE audit_entry SET user_id = 'otro' WHERE audit_id = 'x1'"),
    ).rejects.toThrow(/immutable/);
    expect(await database.first('SELECT new_value FROM audit_entry')).toEqual({
      new_value: '65.0',
    });
  });

  it('is deleted with its attention, like the events it refers to', async () => {
    const database = await withChain();
    await insertAudit(database, 'x1');
    await insertAudit(database, 'x2', { field: 'BIRTH_DATE', new_value: '1994-03-07' });
    await database.run("DELETE FROM attention WHERE attention_id = 'a1'");
    for (const table of ['audit_entry', 'event_start', 'clinical_event']) {
      expect([table, await database.first(`SELECT COUNT(*) AS total FROM ${table}`)]).toEqual([
        table,
        { total: 0 },
      ]);
    }
  });
});
