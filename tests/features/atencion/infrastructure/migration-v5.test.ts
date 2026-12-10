/**
 * Tests for the clinical-evaluation migration (version 5): the detail table of the measurement, its
 * constraints (the same ceilings and lists as the domain and the server), the checks that SQLite
 * cannot put on `clinical_event` (class, no correction, no versions, at most 200 per attention), its
 * immutability, its cascade, and the upgrade of a database that already holds HU-02 data.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  BLEEDING_METHODS,
  BLEEDING_TIMES,
  CAPILLARY_REFILLS,
  CONSCIOUSNESS_LEVELS,
  EVALUATION_CEILINGS,
  HEMOGLOBIN_STATES,
  MAX_MEASUREMENTS,
  MAX_RULES_VERSION_LENGTH,
  SKIN_COLORS,
  type CeilingField,
} from '../../../../src/features/atencion/domain';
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
    class: 'HPP_MEDICION',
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

const VALID: Row = {
  bleeding_ml: 600,
  method: 'GRADUATED_BAG',
  bleeding_time: 'LESS_THAN_2H',
  abnormal_uterine_tone: 0,
  systolic: 100,
  diastolic: 60,
  heart_rate: 110,
  temperature_tenths_c: 365,
  consciousness: 'NORMAL',
  skin_color: 'NORMAL',
  capillary_refill: 'UP_TO_3S',
  hemoglobin_state: 'UNDER_10',
  hemoglobin_tenths_gdl: 95,
  collapse_or_coagulopathy: 0,
  rules_version: 'HPP-PARAM-2026-12-03-borrador',
};

const insertDetail = async (
  database: Database,
  eventId: string,
  extra: Row = {},
): Promise<void> => {
  const row = { event_id: eventId, ...VALID, ...extra };
  const columns = Object.keys(row);
  await database.run(
    `INSERT INTO event_measurement (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
    Object.values(row),
  );
};

let counter = 0;

// Una medición con su evento propio; devuelve si la base la aceptó.
const tryMeasurement = async (database: Database, extra: Row): Promise<'accepted' | 'rejected'> => {
  counter += 1;
  const eventId = `try${counter.toString()}`;
  await insertEvent(database, eventId, 'a1');
  return insertDetail(database, eventId, extra).then(
    () => 'accepted',
    () => 'rejected',
  );
};

const withAttention = async (): Promise<Database> => {
  const database = await openAt(5);
  await insertAttention(database, 'a1');
  return database;
};

// Techos de la tabla que son más amplios que los del dominio; el resto coincide con EVALUATION_CEILINGS.
const TABLE_CEILINGS: Partial<Record<CeilingField, { min: number; max: number }>> = {
  bleedingMl: { min: 0, max: 10_000 },
  temperatureTenthsC: { min: 250, max: 450 },
};

describe('migration v5 · registration', () => {
  it('is registered after version 4 and recorded when applied', async () => {
    expect(OFFLINE_MIGRATIONS.map((migration) => migration.version)).toEqual([1, 2, 3, 4, 5]);
    const database = await openAt(5);
    expect(await database.first('SELECT name FROM schema_migrations WHERE version = 5')).toEqual({
      name: 'clinical-evaluation',
    });
  });

  it('upgrades a database with HU-02 data: the rows stay and the new table is empty', async () => {
    const database = await createSqliteDouble().open('upgrade5.db');
    await migrateUpTo(database, 4);
    await insertAttention(database, 'a1', { current_step: 'P03', local_revision: 3 });
    await insertEvent(database, 'e1', 'a1', { class: 'HPP_INICIO' });
    await database.run("INSERT INTO event_start (event_id, complexity) VALUES ('e1', 'LOW')");
    expect(await runMigrations(database, OFFLINE_MIGRATIONS, () => 5)).toEqual([5]);
    expect(await database.first('SELECT current_step, local_revision FROM attention')).toEqual({
      current_step: 'P03',
      local_revision: 3,
    });
    expect(await database.first('SELECT COUNT(*) AS total FROM clinical_event')).toEqual({
      total: 1,
    });
    expect(await database.first('SELECT COUNT(*) AS total FROM event_measurement')).toEqual({
      total: 0,
    });
  });

  it('is idempotent: opening again applies nothing', async () => {
    const database = await openAt(9);
    expect(await runMigrations(database, OFFLINE_MIGRATIONS, () => 10)).toEqual([]);
  });
});

describe('migration v5 · columns', () => {
  it('has the 14 fields of the evaluation and the rules version, and nothing that is recomputed', async () => {
    const database = await openAt(5);
    expect((await columnsOf(database, 'event_measurement')).sort()).toEqual(
      [
        'event_id',
        'bleeding_ml',
        'method',
        'bleeding_time',
        'abnormal_uterine_tone',
        'systolic',
        'diastolic',
        'heart_rate',
        'temperature_tenths_c',
        'consciousness',
        'skin_color',
        'capillary_refill',
        'hemoglobin_state',
        'hemoglobin_tenths_gdl',
        'collapse_or_coagulopathy',
        'rules_version',
      ].sort(),
    );
  });

  it('has no column for the IC, the result, the stage, the respiratory rate or any identity (CA-03.8, D3-07)', async () => {
    const database = await openAt(5);
    for (const column of await columnsOf(database, 'event_measurement')) {
      expect([column, IDENTITY_WORDS.test(column)]).toEqual([column, false]);
      expect([column, /shock|^ic$|result|stage|resp/i.test(column)]).toEqual([column, false]);
    }
  });
});

describe('migration v5 · constraints', () => {
  it('accepts a complete measurement and one with only the required fields', async () => {
    const database = await withAttention();
    expect(await tryMeasurement(database, {})).toBe('accepted');
    expect(
      await tryMeasurement(database, {
        method: null,
        abnormal_uterine_tone: null,
        temperature_tenths_c: null,
        consciousness: null,
        skin_color: null,
        capillary_refill: null,
        hemoglobin_state: null,
        hemoglobin_tenths_gdl: null,
        collapse_or_coagulopathy: null,
      }),
    ).toBe('accepted');
  });

  it('keeps the ceilings of the domain: each one accepted exactly and rejected one step over', async () => {
    const database = await withAttention();
    // Las dos presiones comparten techo y la TAS debe superar a la TAD: para probar cada límite el otro valor
    // se deja en su extremo, así que el mínimo efectivo de TAS es 2 y el máximo efectivo de TAD es 299.
    const cases: [CeilingField, (value: number) => Row, number, number][] = [
      ['bleedingMl', (value) => ({ bleeding_ml: value }), 0, 10_000],
      ['systolic', (value) => ({ systolic: value, diastolic: 1 }), 2, 300],
      ['diastolic', (value) => ({ diastolic: value, systolic: 300 }), 1, 299],
      ['heartRate', (value) => ({ heart_rate: value }), 1, 300],
      ['temperatureTenthsC', (value) => ({ temperature_tenths_c: value }), 250, 450],
      ['hemoglobinTenthsGdl', (value) => ({ hemoglobin_tenths_gdl: value }), 10, 300],
    ];
    for (const [field, extra, lowest, highest] of cases) {
      const domain = EVALUATION_CEILINGS[field];
      // La tabla (ya publicada) guarda sus propios techos, que nunca son más estrictos que los del dominio
      // (el dominio valida primero): el sangrado baja a 3 000 mL y la temperatura a 32,0–43,0 °C en el dominio,
      // y la tabla conserva 10 000 mL y 25,0–45,0 °C.
      const { min, max } = TABLE_CEILINGS[field] ?? domain;
      expect(domain.min).toBeGreaterThanOrEqual(min);
      expect(domain.max).toBeLessThanOrEqual(max);
      expect([field, 'lowest', await tryMeasurement(database, extra(lowest))]).toEqual([
        field,
        'lowest',
        'accepted',
      ]);
      expect([field, 'highest', await tryMeasurement(database, extra(highest))]).toEqual([
        field,
        'highest',
        'accepted',
      ]);
      expect([field, 'min-1', await tryMeasurement(database, extra(min - 1))]).toEqual([
        field,
        'min-1',
        'rejected',
      ]);
      expect([field, 'max+1', await tryMeasurement(database, extra(max + 1))]).toEqual([
        field,
        'max+1',
        'rejected',
      ]);
    }
  });

  it('requires the systolic pressure to be greater than the diastolic one', async () => {
    const database = await withAttention();
    expect(await tryMeasurement(database, { systolic: 101, diastolic: 100 })).toBe('accepted');
    expect(await tryMeasurement(database, { systolic: 100, diastolic: 100 })).toBe('rejected');
    expect(await tryMeasurement(database, { systolic: 80, diastolic: 85 })).toBe('rejected');
  });

  it('accepts every option of the domain lists and rejects another text', async () => {
    const database = await withAttention();
    const lists: [string, readonly string[]][] = [
      ['method', BLEEDING_METHODS],
      ['bleeding_time', BLEEDING_TIMES],
      ['consciousness', CONSCIOUSNESS_LEVELS],
      ['skin_color', SKIN_COLORS],
      ['capillary_refill', CAPILLARY_REFILLS],
      ['hemoglobin_state', HEMOGLOBIN_STATES],
    ];
    for (const [column, options] of lists) {
      for (const option of options) {
        expect([column, option, await tryMeasurement(database, { [column]: option })]).toEqual([
          column,
          option,
          'accepted',
        ]);
      }
      for (const wrong of ['', 'menos_2h', 'bolsa_graduada', 'X']) {
        expect([column, wrong, await tryMeasurement(database, { [column]: wrong })]).toEqual([
          column,
          wrong,
          'rejected',
        ]);
      }
    }
  });

  it('requires the five required fields and the rules version', async () => {
    const database = await withAttention();
    for (const column of [
      'bleeding_ml',
      'bleeding_time',
      'systolic',
      'diastolic',
      'heart_rate',
      'rules_version',
    ]) {
      expect([column, await tryMeasurement(database, { [column]: null })]).toEqual([
        column,
        'rejected',
      ]);
    }
  });

  it('accepts a rules version of 1 to 60 characters', async () => {
    const database = await withAttention();
    expect(await tryMeasurement(database, { rules_version: 'x' })).toBe('accepted');
    expect(
      await tryMeasurement(database, { rules_version: 'x'.repeat(MAX_RULES_VERSION_LENGTH) }),
    ).toBe('accepted');
    expect(await tryMeasurement(database, { rules_version: '' })).toBe('rejected');
    expect(
      await tryMeasurement(database, { rules_version: 'x'.repeat(MAX_RULES_VERSION_LENGTH + 1) }),
    ).toBe('rejected');
  });

  it('accepts only 0, 1 or nothing for the yes/no fields', async () => {
    const database = await withAttention();
    for (const column of ['abnormal_uterine_tone', 'collapse_or_coagulopathy']) {
      expect([column, await tryMeasurement(database, { [column]: 1 })]).toEqual([
        column,
        'accepted',
      ]);
      expect([column, await tryMeasurement(database, { [column]: 2 })]).toEqual([
        column,
        'rejected',
      ]);
      expect([column, await tryMeasurement(database, { [column]: -1 })]).toEqual([
        column,
        'rejected',
      ]);
    }
  });
});

describe('migration v5 · the parent event', () => {
  it('rejects a detail whose event is not an HPP_MEDICION', async () => {
    const database = await withAttention();
    await insertEvent(database, 'start1', 'a1', { class: 'HPP_INICIO' });
    await expect(insertDetail(database, 'start1')).rejects.toThrow(/HPP_MEDICION/);
  });

  it('rejects a detail whose event does not exist', async () => {
    const database = await withAttention();
    await expect(insertDetail(database, 'nada')).rejects.toThrow();
  });

  it('rejects a measurement that corrects another event or carries a version', async () => {
    const database = await withAttention();
    await insertEvent(database, 'm1', 'a1');
    await insertDetail(database, 'm1');
    await insertEvent(database, 'm2', 'a1', { corrects_event_id: 'm1', correction_reason: 'x' });
    await expect(insertDetail(database, 'm2')).rejects.toThrow(/uncorrected/);
    await insertEvent(database, 'm3', 'a1', { parameter_version_id: 'p1' });
    await expect(insertDetail(database, 'm3')).rejects.toThrow(/without versions/);
    await insertEvent(database, 'm4', 'a1', { content_version_id: 'c1' });
    await expect(insertDetail(database, 'm4')).rejects.toThrow(/without versions/);
  });
});

describe('migration v5 · the limit per attention', () => {
  it('admits 200 measurements and rejects the 201st', async () => {
    const database = await withAttention();
    await insertAttention(database, 'a2', { visit_id: 'visit-a2' });
    for (let n = 1; n <= MAX_MEASUREMENTS; n += 1) {
      await insertEvent(database, `m${n.toString()}`, 'a1');
      await insertDetail(database, `m${n.toString()}`);
    }
    await insertEvent(database, 'm201', 'a1');
    await expect(insertDetail(database, 'm201')).rejects.toThrow(/at most 200/);
    // El tope es por atención: otra atención sigue admitiendo.
    await insertEvent(database, 'other', 'a2');
    await insertDetail(database, 'other');
  });
});

describe('migration v5 · immutability and cascade', () => {
  it('does not let a saved measurement change, in the event or in its detail', async () => {
    const database = await withAttention();
    await insertEvent(database, 'm1', 'a1');
    await insertDetail(database, 'm1');
    await expect(database.run('UPDATE event_measurement SET fc = 1')).rejects.toThrow();
    await expect(
      database.run("UPDATE event_measurement SET heart_rate = 90 WHERE event_id = 'm1'"),
    ).rejects.toThrow(/immutable/);
    await expect(
      database.run("UPDATE event_measurement SET rules_version = 'otra' WHERE event_id = 'm1'"),
    ).rejects.toThrow(/immutable/);
    await expect(
      database.run("UPDATE clinical_event SET occurred_at = 5 WHERE event_id = 'm1'"),
    ).rejects.toThrow(/immutable/);
  });

  it('removes the details when the attention is purged', async () => {
    const database = await withAttention();
    await insertEvent(database, 'm1', 'a1');
    await insertDetail(database, 'm1');
    await database.run("DELETE FROM attention WHERE attention_id = 'a1'");
    expect(await database.first('SELECT COUNT(*) AS total FROM event_measurement')).toEqual({
      total: 0,
    });
    expect(await database.first('SELECT COUNT(*) AS total FROM clinical_event')).toEqual({
      total: 0,
    });
  });
});
