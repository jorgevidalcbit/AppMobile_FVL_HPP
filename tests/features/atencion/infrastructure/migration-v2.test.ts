/**
 * Tests for the clinical-core migration (version 2): tables, constraints,
 * immutable events, cascade deletion and the absence of patient identity.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { columnsOf, insertAttention, openAt } from '../../../support/schema';

const TABLES = ['attention', 'visit_state_change', 'clinical_event', 'event_start'] as const;
const IDENTITY_WORDS =
  /name|nombre|document|documento|cedula|identif|phone|telefono|celular|email|correo|address|direccion|patient|paciente/i;

const insertEvent = async (
  database: Awaited<ReturnType<typeof openAt>>,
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

describe('migration v2 · clinical core', () => {
  it('creates the four clinical tables and records the version', async () => {
    const database = await openAt(2);
    const names = (
      await database.all<{ readonly name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
      )
    ).map((row) => row.name);
    expect(names).toEqual(expect.arrayContaining([...TABLES]));
    expect(await database.first('SELECT MAX(version) AS version FROM schema_migrations')).toEqual({
      version: 2,
    });
  });

  it('has no column for the name, document, phone or any identity of the patient', async () => {
    const database = await openAt(2);
    for (const table of TABLES) {
      for (const column of await columnsOf(database, table)) {
        expect([table, column, IDENTITY_WORDS.test(column)]).toEqual([table, column, false]);
      }
    }
  });

  it('rejects any UPDATE of a clinical event or of its start detail', async () => {
    const database = await openAt(2);
    await insertAttention(database, 'a1');
    await insertEvent(database, 'e1', 'a1');
    await database.run("INSERT INTO event_start (event_id, complexity) VALUES ('e1', 'LOW')");
    await expect(
      database.run("UPDATE clinical_event SET class = 'HPP_MEDICION' WHERE event_id = 'e1'"),
    ).rejects.toThrow(/immutable/);
    await expect(
      database.run("UPDATE clinical_event SET occurred_at = 5 WHERE event_id = 'e1'"),
    ).rejects.toThrow(/immutable/);
    await expect(
      database.run("UPDATE event_start SET complexity = 'MEDIUM_HIGH' WHERE event_id = 'e1'"),
    ).rejects.toThrow(/immutable/);
    expect(await database.first('SELECT complexity FROM event_start')).toEqual({
      complexity: 'LOW',
    });
  });

  it('accepts a correction as a new event that points to the original with a reason', async () => {
    const database = await openAt(2);
    await insertAttention(database, 'a1');
    await insertEvent(database, 'e1', 'a1');
    await insertEvent(database, 'e2', 'a1', {
      class: 'HPP_MEDICION',
      corrects_event_id: 'e1',
      correction_reason: 'error de digitación',
    });
    await expect(
      insertEvent(database, 'e3', 'a1', { class: 'HPP_MEDICION', corrects_event_id: 'e1' }),
    ).rejects.toThrow(/CHECK/);
    await expect(
      insertEvent(database, 'e4', 'a1', {
        class: 'HPP_MEDICION',
        correction_reason: 'solo motivo',
      }),
    ).rejects.toThrow(/CHECK/);
  });

  it('allows exactly one uncorrected start event per attention', async () => {
    const database = await openAt(2);
    await insertAttention(database, 'a1');
    await insertAttention(database, 'a2');
    await insertEvent(database, 'e1', 'a1');
    await expect(insertEvent(database, 'e2', 'a1')).rejects.toThrow(/UNIQUE/);
    await insertEvent(database, 'e3', 'a2');
  });

  it('keeps the insertion order of events in recorded_seq', async () => {
    const database = await openAt(2);
    await insertAttention(database, 'a1');
    await insertEvent(database, 'e-b', 'a1');
    await insertEvent(database, 'e-a', 'a1', { class: 'HPP_MEDICION', occurred_at: 1_000 });
    const rows = await database.all<{ readonly event_id: string }>(
      'SELECT event_id FROM clinical_event ORDER BY recorded_seq',
    );
    expect(rows.map((row) => row.event_id)).toEqual(['e-b', 'e-a']);
  });

  it('deletes the whole attention with its events, start detail and state changes', async () => {
    const database = await openAt(2);
    await insertAttention(database, 'a1');
    await insertEvent(database, 'e1', 'a1');
    await database.run("INSERT INTO event_start (event_id, complexity) VALUES ('e1', 'LOW')");
    await database.run(
      "INSERT INTO visit_state_change (id, attention_id, ord, state, occurred_at, offset_min, user_id) VALUES ('v1', 'a1', 1, 'OPEN', 1, 0, 'user-1')",
    );
    await database.run("DELETE FROM attention WHERE attention_id = 'a1'");
    for (const table of TABLES) {
      expect(await database.first(`SELECT COUNT(*) AS total FROM ${table}`)).toEqual({ total: 0 });
    }
  });

  it('enforces the attention invariants with CHECK constraints', async () => {
    const database = await openAt(2);
    await expect(insertAttention(database, 'x1', { visit_state: 'DONE' })).rejects.toThrow(/CHECK/);
    await expect(insertAttention(database, 'x2', { local_revision: 0 })).rejects.toThrow(/CHECK/);
    await expect(
      insertAttention(database, 'x3', { local_revision: 1, synced_revision: 2 }),
    ).rejects.toThrow(/CHECK/);
    await expect(insertAttention(database, 'x4', { current_step: 'P'.repeat(41) })).rejects.toThrow(
      /CHECK/,
    );
    // CLOSED exige fecha de cierre y una fecha de cierre exige CLOSED.
    await expect(insertAttention(database, 'x5', { visit_state: 'CLOSED' })).rejects.toThrow(
      /CHECK/,
    );
    await expect(
      insertAttention(database, 'x6', { closed_at: 5, closed_offset_min: 0 }),
    ).rejects.toThrow(/CHECK/);
    await insertAttention(database, 'ok', {
      visit_state: 'CLOSED',
      closed_at: 5,
      closed_offset_min: -300,
    });
  });

  it('rejects invalid classes, complexity levels and duplicated state order', async () => {
    const database = await openAt(2);
    await insertAttention(database, 'a1');
    await expect(insertEvent(database, 'e1', 'a1', { class: 'OTRA' })).rejects.toThrow(/CHECK/);
    await insertEvent(database, 'e2', 'a1');
    await expect(
      database.run("INSERT INTO event_start (event_id, complexity) VALUES ('e2', 'ALTA')"),
    ).rejects.toThrow(/CHECK/);
    const state = (id: string, ord: number) =>
      database.run(
        "INSERT INTO visit_state_change (id, attention_id, ord, state, occurred_at, offset_min, user_id) VALUES (?, 'a1', ?, 'OPEN', 1, 0, 'u')",
        [id, ord],
      );
    await state('s1', 1);
    await expect(state('s2', 1)).rejects.toThrow(/UNIQUE/);
    await expect(state('s3', 0)).rejects.toThrow(/CHECK/);
  });

  it('refuses an event for an attention that does not exist', async () => {
    const database = await openAt(2);
    await expect(insertEvent(database, 'e1', 'ghost')).rejects.toThrow(/FOREIGN KEY/);
  });
});
