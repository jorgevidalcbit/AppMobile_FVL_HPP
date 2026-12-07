/**
 * Tests for the team-activation migration (version 6): the detail table of the activation, its
 * constraints, the checks that SQLite cannot put on `clinical_event` (class, no versions, a
 * correction of another activation of the same attention, at most 100 per attention), the linear
 * chain, its immutability and cascade, the audit that now admits the leader, and the upgrade of a
 * database that already holds HU-02 audit entries (the rows and their order stay).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { MAX_ACTIVATION_EVENTS, MAX_LEADER_LENGTH } from '../../../../src/features/atencion/domain';
import { runMigrations } from '../../../../src/features/offline/infrastructure/migrations';
import { OFFLINE_MIGRATIONS } from '../../../../src/features/offline/infrastructure/offline-migrations';
import { columnsOf, insertAttention, migrateUpTo, openAt } from '../../../support/schema';
import { createSqliteDouble } from '../../../support/sqlite-double';

type Database = Awaited<ReturnType<typeof openAt>>;
type Row = Record<string, string | number | null>;

const IDENTITY_WORDS =
  /name|nombre|document|documento|cedula|identif|phone|telefono|celular|email|correo|address|direccion|patient|paciente/i;

const insertEvent = async (
  database: Database,
  eventId: string,
  attentionId: string,
  extra: Row = {},
): Promise<void> => {
  const row = {
    event_id: eventId,
    attention_id: attentionId,
    class: 'HPP_ACTIVACION',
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

const insertDetail = async (
  database: Database,
  eventId: string,
  extra: Row = {},
): Promise<void> => {
  const row = { event_id: eventId, team_defined: 0, leader: 'Dra. Perez', ...extra };
  const columns = Object.keys(row);
  await database.run(
    `INSERT INTO event_activation (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
    Object.values(row),
  );
};

const insertAudit = async (database: Database, auditId: string, extra: Row = {}): Promise<void> => {
  const row = {
    audit_id: auditId,
    attention_id: 'a1',
    event_id: 'x1',
    field: 'LEADER',
    previous_value: null,
    new_value: 'Dra. Perez',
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

const outcome = (work: Promise<unknown>): Promise<'accepted' | 'rejected'> =>
  work.then(
    () => 'accepted',
    () => 'rejected',
  );

const withAttention = async (): Promise<Database> => {
  const database = await openAt(6);
  await insertAttention(database, 'a1');
  return database;
};

// Una atención con su activación original (`x1`) ya guardada.
const withOriginal = async (): Promise<Database> => {
  const database = await withAttention();
  await insertEvent(database, 'x1', 'a1');
  await insertDetail(database, 'x1');
  return database;
};

const CHANGE = { corrects_event_id: 'x1', correction_reason: 'CAMBIO_DE_LIDER' };

describe('migration v6 · registration', () => {
  it('is registered and recorded when applied (versions 7 to 9 come after it)', async () => {
    expect(OFFLINE_MIGRATIONS.map((migration) => migration.version)).toContain(6);
    const database = await openAt(6);
    expect(await database.first('SELECT name FROM schema_migrations WHERE version = 6')).toEqual({
      name: 'team-activation',
    });
  });

  it('is idempotent: opening again applies nothing', async () => {
    const database = await openAt(9);
    expect(await runMigrations(database, OFFLINE_MIGRATIONS, () => 10)).toEqual([]);
  });

  it('stores no identity of the patient in the new table', async () => {
    const database = await openAt(6);
    const columns = await columnsOf(database, 'event_activation');
    expect(columns).toEqual(['event_id', 'team_defined', 'leader']);
    expect(columns.filter((column) => IDENTITY_WORDS.test(column))).toEqual([]);
  });
});

describe('migration v6 · detail constraints', () => {
  it('accepts the team defined or not, with or without leader', async () => {
    const database = await withAttention();
    await insertEvent(database, 'x1', 'a1');
    expect(await outcome(insertDetail(database, 'x1', { team_defined: 1, leader: null }))).toBe(
      'accepted',
    );
  });

  it.each([
    ['a team_defined outside 0/1', { team_defined: 2 }],
    ['a null team_defined', { team_defined: null }],
    ['an empty leader', { leader: '' }],
    ['a leader of 41 characters', { leader: 'a'.repeat(MAX_LEADER_LENGTH + 1) }],
  ])('rejects %s', async (_name, extra) => {
    const database = await withAttention();
    await insertEvent(database, 'x1', 'a1');
    expect(await outcome(insertDetail(database, 'x1', extra))).toBe('rejected');
  });

  it('accepts a leader of exactly 40 characters', async () => {
    const database = await withAttention();
    await insertEvent(database, 'x1', 'a1');
    expect(
      await outcome(insertDetail(database, 'x1', { leader: 'a'.repeat(MAX_LEADER_LENGTH) })),
    ).toBe('accepted');
  });

  it('is immutable', async () => {
    const database = await withOriginal();
    await expect(database.run("UPDATE event_activation SET leader = 'X'")).rejects.toThrow(
      /immutable/,
    );
  });

  it('goes away with its event and its attention', async () => {
    const database = await withOriginal();
    await database.run("DELETE FROM attention WHERE attention_id = 'a1'");
    expect(await database.first('SELECT COUNT(*) AS total FROM event_activation')).toEqual({
      total: 0,
    });
  });
});

describe('migration v6 · the event of the detail', () => {
  it('must be an HPP_ACTIVACION event', async () => {
    const database = await withAttention();
    await insertEvent(database, 'm1', 'a1', { class: 'HPP_MEDICION' });
    expect(await outcome(insertDetail(database, 'm1'))).toBe('rejected');
  });

  it('must exist', async () => {
    const database = await withAttention();
    expect(await outcome(insertDetail(database, 'ghost'))).toBe('rejected');
  });

  it('carries no parameter or content version', async () => {
    const database = await withAttention();
    await insertEvent(database, 'v1', 'a1', { parameter_version_id: 'p1' });
    expect(await outcome(insertDetail(database, 'v1'))).toBe('rejected');
    await insertAttention(database, 'a2');
    await insertEvent(database, 'v2', 'a2', { content_version_id: 'c1' });
    expect(await outcome(insertDetail(database, 'v2'))).toBe('rejected');
  });

  it('corrects another activation of the same attention', async () => {
    const database = await withOriginal();
    await insertEvent(database, 'x2', 'a1', {
      corrects_event_id: 'x1',
      correction_reason: 'EQUIPO_DEFINIDO',
    });
    expect(await outcome(insertDetail(database, 'x2', { team_defined: 1 }))).toBe('accepted');
  });

  it('cannot correct an event of another class', async () => {
    const database = await withAttention();
    await insertEvent(database, 'm1', 'a1', { class: 'HPP_MEDICION' });
    await insertEvent(database, 'x2', 'a1', {
      corrects_event_id: 'm1',
      correction_reason: 'CAMBIO_DE_LIDER',
    });
    expect(await outcome(insertDetail(database, 'x2'))).toBe('rejected');
  });

  it('cannot correct an activation of another attention', async () => {
    const database = await withOriginal();
    await insertAttention(database, 'a2');
    await insertEvent(database, 'y1', 'a2', CHANGE);
    expect(await outcome(insertDetail(database, 'y1'))).toBe('rejected');
  });

  it('admits at most 100 activation events per attention, counted per attention', async () => {
    const database = await withAttention();
    await insertAttention(database, 'a2');
    let previous: string | null = null;
    for (let index = 1; index <= MAX_ACTIVATION_EVENTS; index += 1) {
      const id = `c${index.toString()}`;
      await insertEvent(
        database,
        id,
        'a1',
        previous === null
          ? {}
          : { corrects_event_id: previous, correction_reason: 'CAMBIO_DE_LIDER' },
      );
      await insertDetail(database, id, { leader: `Lider ${index.toString()}` });
      previous = id;
    }
    await insertEvent(database, 'over', 'a1', {
      corrects_event_id: previous,
      correction_reason: 'CAMBIO_DE_LIDER',
    });
    expect(await outcome(insertDetail(database, 'over'))).toBe('rejected');
    await insertEvent(database, 'other', 'a2');
    expect(await outcome(insertDetail(database, 'other'))).toBe('accepted');
  });
});

describe('migration v6 · the linear chain', () => {
  it('allows one original activation per attention', async () => {
    const database = await withOriginal();
    expect(await outcome(insertEvent(database, 'x9', 'a1'))).toBe('rejected');
    await insertAttention(database, 'a2');
    expect(await outcome(insertEvent(database, 'y1', 'a2'))).toBe('accepted');
  });

  it('allows one correction per event: no fork', async () => {
    const database = await withOriginal();
    expect(await outcome(insertEvent(database, 'x2', 'a1', CHANGE))).toBe('accepted');
    expect(await outcome(insertEvent(database, 'x3', 'a1', CHANGE))).toBe('rejected');
  });

  it('does not touch the chain of the start events', async () => {
    const database = await withAttention();
    await insertEvent(database, 's1', 'a1', { class: 'HPP_INICIO' });
    await insertEvent(database, 's2', 'a1', {
      class: 'HPP_INICIO',
      corrects_event_id: 's1',
      correction_reason: 'DATOS_INICIALES',
    });
    await insertEvent(database, 'x1', 'a1');
    expect(await database.first('SELECT COUNT(*) AS total FROM clinical_event')).toEqual({
      total: 3,
    });
  });
});

describe('migration v6 · the audit admits the leader', () => {
  it('accepts the three fields and nothing else', async () => {
    const database = await withOriginal();
    expect(await outcome(insertAudit(database, 'au1'))).toBe('accepted');
    expect(
      await outcome(insertAudit(database, 'au2', { field: 'WEIGHT_KG', new_value: '65.0' })),
    ).toBe('accepted');
    expect(
      await outcome(insertAudit(database, 'au3', { field: 'BIRTH_DATE', new_value: '1994-03-07' })),
    ).toBe('accepted');
    expect(await outcome(insertAudit(database, 'au4', { field: 'NAME' }))).toBe('rejected');
  });

  it('keeps its constraints: values of at most 40 characters, a change in each entry', async () => {
    const database = await withOriginal();
    expect(await outcome(insertAudit(database, 'au1', { new_value: 'a'.repeat(41) }))).toBe(
      'rejected',
    );
    expect(
      await outcome(insertAudit(database, 'au2', { previous_value: 'x', new_value: 'x' })),
    ).toBe('rejected');
    expect(await outcome(insertAudit(database, 'dup'))).toBe('accepted');
    expect(await outcome(insertAudit(database, 'dup'))).toBe('rejected');
  });

  it('is still immutable and still goes away with its attention', async () => {
    const database = await withOriginal();
    await insertAudit(database, 'au1');
    await expect(database.run("UPDATE audit_entry SET new_value = 'X'")).rejects.toThrow(
      /immutable/,
    );
    await database.run("DELETE FROM attention WHERE attention_id = 'a1'");
    expect(await database.first('SELECT COUNT(*) AS total FROM audit_entry')).toEqual({ total: 0 });
  });

  it('keeps the index of the attention and the insertion order', async () => {
    const database = await withOriginal();
    await insertAudit(database, 'z-last', { occurred_at: 1 });
    await insertAudit(database, 'a-first', {
      field: 'WEIGHT_KG',
      new_value: '65.0',
      occurred_at: 9,
    });
    const rows = await database.all<{ audit_id: string }>(
      'SELECT audit_id FROM audit_entry WHERE attention_id = ? ORDER BY recorded_seq',
      ['a1'],
    );
    expect(rows.map((row) => row.audit_id)).toEqual(['z-last', 'a-first']);
    const indexes = await database.all<{ name: string }>("PRAGMA index_list('audit_entry')");
    expect(indexes.map((index) => index.name)).toContain('audit_entry_attention');
  });
});

describe('migration v6 · upgrading a database with data', () => {
  it('keeps the audit entries of HU-02 with their sequence and takes the new field afterwards', async () => {
    const database = await createSqliteDouble().open('upgrade6.db');
    await migrateUpTo(database, 5);
    await insertAttention(database, 'a1', { current_step: 'P03', local_revision: 4 });
    await insertEvent(database, 's1', 'a1', { class: 'HPP_INICIO' });
    await database.run("INSERT INTO event_start (event_id, complexity) VALUES ('s1', 'LOW')");
    await insertEvent(database, 's2', 'a1', {
      class: 'HPP_INICIO',
      corrects_event_id: 's1',
      correction_reason: 'DATOS_INICIALES',
    });
    await database.run(
      "INSERT INTO event_start (event_id, complexity, birth_date, weight_tenths_kg) VALUES ('s2', 'LOW', '1994-03-07', 655)",
    );
    await insertAudit(database, 'old-1', {
      event_id: 's2',
      field: 'BIRTH_DATE',
      new_value: '1994-03-07',
    });
    await insertAudit(database, 'old-2', { event_id: 's2', field: 'WEIGHT_KG', new_value: '65.5' });
    const before = await database.all('SELECT * FROM audit_entry ORDER BY recorded_seq');
    expect(await runMigrations(database, OFFLINE_MIGRATIONS, () => 6)).toEqual([6, 7, 8, 9]);
    expect(await database.all('SELECT * FROM audit_entry ORDER BY recorded_seq')).toEqual(before);
    expect(await database.first('SELECT current_step, local_revision FROM attention')).toEqual({
      current_step: 'P03',
      local_revision: 4,
    });
    expect(await database.first('SELECT COUNT(*) AS total FROM event_activation')).toEqual({
      total: 0,
    });
    // La secuencia sigue desde donde iba: una entrada nueva queda después de las anteriores.
    await insertEvent(database, 'x1', 'a1');
    await insertDetail(database, 'x1');
    await insertAudit(database, 'new-1', { event_id: 'x1' });
    const seqs = await database.all<{ audit_id: string; recorded_seq: number }>(
      'SELECT audit_id, recorded_seq FROM audit_entry ORDER BY recorded_seq',
    );
    expect(seqs.map((row) => row.audit_id)).toEqual(['old-1', 'old-2', 'new-1']);
    expect(seqs[2]?.recorded_seq).toBeGreaterThan(seqs[1]?.recorded_seq ?? Infinity);
  });

  it('upgrades an empty audit table', async () => {
    const database = await createSqliteDouble().open('upgrade6-empty.db');
    await migrateUpTo(database, 5);
    expect(await runMigrations(database, OFFLINE_MIGRATIONS, () => 6)).toEqual([6, 7, 8, 9]);
    expect(await database.first('SELECT COUNT(*) AS total FROM audit_entry')).toEqual({ total: 0 });
  });
});
