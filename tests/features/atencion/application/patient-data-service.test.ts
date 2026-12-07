/**
 * Tests for saving and reading the basic data of the patient (F2 and F3 of HU-02, E-07): the
 * correction of the start event, one audit entry per changed field, the new revision and the pending
 * operation are written in ONE transaction; a save that changes nothing writes nothing; and what is
 * queued is exactly what the local database holds (CA-02.7, CA-02.8, CA-E07.1 to CA-E07.7).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import { createClock } from '../../../../src/core/runtime/clock';
import { createSha256 } from '../../../../src/core/runtime';
import { createAttentionService } from '../../../../src/features/atencion/application/attention-service';
import { createPatientDataService } from '../../../../src/features/atencion/application/patient-data-service';
import type { ChangeRecorder } from '../../../../src/features/atencion/application/ports';
import {
  auditedValuesOf,
  headOfStartChain,
  patientDataOf,
  replayAudit,
} from '../../../../src/features/atencion/domain';
import {
  createChangePreparer,
  createUpdatePreparer,
  snapshotOfRecords,
} from '../../../../src/features/atencion/infrastructure/attention-change';
import { createSqliteAttentionRepository } from '../../../../src/features/atencion/infrastructure/sqlite-attention-repository';
import { buildAttentionBody } from '../../../../src/features/offline/domain/canonical-body';
import { startOf } from '../../../support/hpp-contract';
import { createTestOffline } from '../../../support/offline-fakes';
import { createSqliteDouble } from '../../../support/sqlite-double';

// 03:15 UTC del 4 de diciembre es 22:15 del 3 de diciembre en Colombia: «hoy» local es el día 3.
const OPENED = Date.UTC(2026, 11, 4, 3, 15);
const OFFSET = -300;
const USER = 'user-1';

const uuidSource = (): (() => string) => {
  let next = 0;
  return () => {
    next += 1;
    return `${next.toString(16).padStart(8, '0')}-0000-4000-8000-000000000000`;
  };
};

const hasher = createSha256();

const setup = (
  options: {
    readonly recordFails?: boolean;
    readonly control?: { diskFullOnAudit: boolean };
    readonly beforePrepare?: (attentionId: string) => Promise<void>;
  } = {},
) => {
  const control = options.control ?? { diskFullOnAudit: false };
  const double = createSqliteDouble({
    failOn: (sql) => control.diskFullOnAudit && /INSERT INTO audit_entry/.test(sql),
    failMessage: 'database or disk is full',
  });
  const offline = createTestOffline({ double });
  const repository = createSqliteAttentionRepository();
  const ids = { uuid: uuidSource() };
  const clockState = { now: OPENED };
  const clock = createClock(
    () => clockState.now,
    () => OFFSET,
  );
  const recordChange: ChangeRecorder = async (tx, change) => {
    if (options.recordFails) {
      throw new Error('falla al encolar');
    }
    return offline.services.recordChange(tx, change);
  };
  const attentions = createAttentionService({
    unitOfWork: offline.services.unitOfWork,
    repository,
    prepareChange: createChangePreparer(hasher),
    recordChange: offline.services.recordChange,
    ids,
    clock,
  });
  const prepareUpdate = createUpdatePreparer(hasher);
  const patientData = createPatientDataService({
    unitOfWork: offline.services.unitOfWork,
    repository,
    reader: offline.services.reader,
    prepareUpdate: async (records) => {
      await options.beforePrepare?.(records.attention.attentionId);
      return prepareUpdate(records);
    },
    recordChange,
    ids,
    clock,
  });
  const database = () => offline.services.readDatabase();
  const count = async (table: string): Promise<number> =>
    (await (await database()).first<{ total: number }>(`SELECT COUNT(*) AS total FROM ${table}`))
      ?.total ?? -1;
  const start = async (level: 'LOW' | 'MEDIUM_HIGH' = 'LOW'): Promise<string> => {
    const result = await attentions.start({ level, userId: USER });
    if (!result.ok) {
      throw new Error('should start');
    }
    return result.attentionId;
  };
  const advance = (ms = 60_000): void => {
    clockState.now += ms;
  };
  return {
    ...offline,
    repository,
    patientData,
    count,
    start,
    advance,
    database,
    clockState,
    control,
  };
};

type Setup = ReturnType<typeof setup>;

const data = (birthDate: string, weightTenthsKg: number | null) => ({ birthDate, weightTenthsKg });

const outbox = async (s: Setup) =>
  (
    await (
      await s.database()
    ).all<{
      operation: string;
      status: string;
      payload_revision: number;
      payload: string;
    }>('SELECT operation, status, payload_revision, payload FROM outbox ORDER BY seq')
  ).map((row) => ({
    ...row,
    body: JSON.parse(row.payload) as ReturnType<typeof buildAttentionBody>,
  }));

const chainOf = async (s: Setup, attentionId: string) =>
  s.repository.startChainOf(await s.services.reader(), attentionId);

const attentionOf = async (s: Setup, attentionId: string) =>
  s.repository.find(await s.services.reader(), attentionId);

const spy = () => {
  const state = { calls: 0 };
  return {
    state,
    fn: () => {
      state.calls += 1;
    },
  };
};

describe('PatientDataService.save · first capture (CA-02.7, CA-E07.1)', () => {
  it('writes the correction, the audit of both fields, the revision and the step', async () => {
    const s = setup();
    const attentionId = await s.start();
    s.advance();
    expect(
      await s.patientData.save({ attentionId, data: data('1994-03-07', 655), userId: USER }),
    ).toEqual({ ok: true, changed: true });
    const chain = await chainOf(s, attentionId);
    expect(chain).toHaveLength(2);
    expect(chain[1]).toMatchObject({
      correctsEventId: chain[0]?.eventId,
      correctionReason: 'DATOS_INICIALES',
      complexity: 'LOW',
      birthDate: '1994-03-07',
      weightTenthsKg: 655,
      occurredAt: OPENED + 60_000,
      offsetMin: OFFSET,
      userId: USER,
    });
    const audit = await s.repository.auditEntriesOf(await s.services.reader(), attentionId);
    expect(
      audit.map((entry) => [entry.field, entry.previousValue, entry.newValue, entry.userId]),
    ).toEqual([
      ['BIRTH_DATE', null, '1994-03-07', USER],
      ['WEIGHT_KG', null, '65.5', USER],
    ]);
    expect(
      audit.every(
        (entry) => entry.eventId === chain[1]?.eventId && entry.occurredAt === OPENED + 60_000,
      ),
    ).toBe(true);
    expect(await attentionOf(s, attentionId)).toMatchObject({
      localRevision: 2,
      currentStep: 'P03',
    });
  });

  it('audits only the date when the weight is left empty', async () => {
    const s = setup();
    const attentionId = await s.start();
    await s.patientData.save({ attentionId, data: data('1994-03-07', null), userId: USER });
    const audit = await s.repository.auditEntriesOf(await s.services.reader(), attentionId);
    expect(audit.map((entry) => entry.field)).toEqual(['BIRTH_DATE']);
    expect(patientDataOf(headOfStartChain(await chainOf(s, attentionId))!)).toEqual({
      birthDate: '1994-03-07',
      weightTenthsKg: null,
    });
  });

  it('replaces the pending create with one operation that carries the whole body', async () => {
    const s = setup();
    const attentionId = await s.start();
    await s.patientData.save({ attentionId, data: data('1994-03-07', 655), userId: USER });
    const rows = await outbox(s);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ operation: 'create', status: 'pending', payload_revision: 2 });
    expect(rows[0]?.body.atencion.eventos).toHaveLength(2);
    expect(startOf(rows[0]?.body.atencion.eventos[1])).toEqual({
      complejidad: 'BAJA',
      nacimientoFecha: '1994-03-07',
      pesoKg: 65.5,
    });
    expect(rows[0]?.body.atencion.auditoria.map((item) => [item.campo, item.valorNuevo])).toEqual([
      ['NACIMIENTO_FECHA', '1994-03-07'],
      ['PESO_KG', '65.5'],
    ]);
    expect(rows[0]?.body.atencion.pasoActual).toBe('P03');
  });

  it('queues exactly what the local database holds (what is saved is what travels)', async () => {
    const s = setup();
    const attentionId = await s.start('MEDIUM_HIGH');
    await s.patientData.save({ attentionId, data: data('1994-03-07', 655), userId: USER });
    s.advance();
    await s.patientData.save({ attentionId, data: data('1994-03-08', null), userId: USER });
    const reader = await s.services.reader();
    const attention = (await s.repository.find(reader, attentionId))!;
    const rebuilt = buildAttentionBody(
      snapshotOfRecords({
        attention,
        stateChanges: await s.repository.stateChangesOf(reader, attentionId),
        startEvents: await s.repository.startChainOf(reader, attentionId),
        auditEntries: await s.repository.auditEntriesOf(reader, attentionId),
        measurementEvents: await s.repository.measurementsOf(reader, attentionId),
        activationEvents: await s.repository.activationChainOf(reader, attentionId),
        contactEvents: await s.repository.contactsOf(reader, attentionId),
        treatmentEvents: await s.repository.treatmentsOf(reader, attentionId),
      }),
    );
    const rows = await outbox(s);
    expect(rows[rows.length - 1]?.body).toEqual(rebuilt);
    expect(rows[rows.length - 1]?.payload_revision).toBe(attention.localRevision);
  });

  it('asks for the sync pass once, after the commit', async () => {
    const s = setup();
    const attentionId = await s.start();
    const afterSave = spy();
    await s.patientData.save(
      { attentionId, data: data('1994-03-07', 655), userId: USER },
      afterSave.fn,
    );
    expect(afterSave.state.calls).toBe(1);
  });

  it('keeps what was saved if the request for the sync pass fails', async () => {
    const s = setup();
    const attentionId = await s.start();
    const result = await s.patientData.save(
      { attentionId, data: data('1994-03-07', 655), userId: USER },
      () => {
        throw new Error('el motor no responde');
      },
    );
    expect(result).toEqual({ ok: true, changed: true });
    expect(await s.count('audit_entry')).toBe(2);
  });
});

describe('PatientDataService.save · later changes (CA-E07.2, CA-E07.3)', () => {
  const firstSave = async () => {
    const s = setup();
    const attentionId = await s.start();
    await s.patientData.save({ attentionId, data: data('1994-03-07', 655), userId: USER });
    s.advance();
    return { s, attentionId };
  };

  it('audits only the weight when only the weight changes, from the old to the new value', async () => {
    const { s, attentionId } = await firstSave();
    expect(
      await s.patientData.save({ attentionId, data: data('1994-03-07', 700), userId: USER }),
    ).toEqual({
      ok: true,
      changed: true,
    });
    const audit = await s.repository.auditEntriesOf(await s.services.reader(), attentionId);
    expect(
      audit.slice(2).map((entry) => [entry.field, entry.previousValue, entry.newValue]),
    ).toEqual([['WEIGHT_KG', '65.5', '70.0']]);
    const chain = await chainOf(s, attentionId);
    expect(chain[2]).toMatchObject({
      correctionReason: 'CAMBIO_DE_DATOS',
      correctsEventId: chain[1]?.eventId,
    });
    expect(await attentionOf(s, attentionId)).toMatchObject({
      localRevision: 3,
      currentStep: 'P03',
    });
  });

  it('audits only the date when only the date changes', async () => {
    const { s, attentionId } = await firstSave();
    await s.patientData.save({ attentionId, data: data('1994-03-08', 655), userId: USER });
    const audit = await s.repository.auditEntriesOf(await s.services.reader(), attentionId);
    expect(
      audit.slice(2).map((entry) => [entry.field, entry.previousValue, entry.newValue]),
    ).toEqual([['BIRTH_DATE', '1994-03-07', '1994-03-08']]);
  });

  it('audits clearing the weight with an empty new value', async () => {
    const { s, attentionId } = await firstSave();
    await s.patientData.save({ attentionId, data: data('1994-03-07', null), userId: USER });
    const audit = await s.repository.auditEntriesOf(await s.services.reader(), attentionId);
    expect(
      audit.slice(2).map((entry) => [entry.field, entry.previousValue, entry.newValue]),
    ).toEqual([['WEIGHT_KG', '65.5', null]]);
    expect(
      patientDataOf(headOfStartChain(await chainOf(s, attentionId))!).weightTenthsKg,
    ).toBeNull();
  });

  it('writes one event and one entry per changed field when both change', async () => {
    const { s, attentionId } = await firstSave();
    await s.patientData.save({ attentionId, data: data('1990-01-01', 800), userId: USER });
    expect(await s.count('clinical_event')).toBe(3);
    expect(await s.count('audit_entry')).toBe(4);
  });

  it('keeps the level of the hospital in every correction (CA-01.6)', async () => {
    const s = setup();
    const attentionId = await s.start('MEDIUM_HIGH');
    await s.patientData.save({ attentionId, data: data('1994-03-07', 655), userId: USER });
    await s.patientData.save({ attentionId, data: data('1994-03-07', 700), userId: USER });
    expect((await chainOf(s, attentionId)).map((event) => event.complexity)).toEqual([
      'MEDIUM_HIGH',
      'MEDIUM_HIGH',
      'MEDIUM_HIGH',
    ]);
  });
});

describe('PatientDataService.save · nothing changed (D2-04, P23)', () => {
  it('writes nothing, does not raise the revision, does not queue and does not ask for the sync pass', async () => {
    const s = setup();
    const attentionId = await s.start();
    await s.patientData.save({ attentionId, data: data('1994-03-07', 655), userId: USER });
    const before = {
      events: await s.count('clinical_event'),
      starts: await s.count('event_start'),
      audit: await s.count('audit_entry'),
      outbox: await outbox(s),
      attention: await attentionOf(s, attentionId),
    };
    const afterSave = spy();
    s.advance();
    expect(
      await s.patientData.save(
        { attentionId, data: data('1994-03-07', 655), userId: USER },
        afterSave.fn,
      ),
    ).toEqual({ ok: true, changed: false });
    expect(await s.count('clinical_event')).toBe(before.events);
    expect(await s.count('event_start')).toBe(before.starts);
    expect(await s.count('audit_entry')).toBe(before.audit);
    expect(await outbox(s)).toEqual(before.outbox);
    expect(await attentionOf(s, attentionId)).toEqual(before.attention);
    expect(afterSave.state.calls).toBe(0);
  });

  it('treats a weight written with and without the decimal as the same', async () => {
    const s = setup();
    const attentionId = await s.start();
    await s.patientData.save({ attentionId, data: data('1994-03-07', 650), userId: USER });
    expect(
      await s.patientData.save({ attentionId, data: data('1994-03-07', 650), userId: USER }),
    ).toMatchObject({
      changed: false,
    });
  });
});

describe('PatientDataService.save · what it refuses', () => {
  it('answers ATENCION_NO_ENCONTRADA for an attention that is not on the device and writes nothing', async () => {
    const s = setup();
    expect(
      await s.patientData.save({
        attentionId: 'a0000099-0000-4000-8000-000000000000',
        data: data('1994-03-07', null),
        userId: USER,
      }),
    ).toEqual({ ok: false, error: 'ATENCION_NO_ENCONTRADA' });
    expect(await s.count('audit_entry')).toBe(0);
  });

  it('treats the attention of another user of the device as if it did not exist', async () => {
    const s = setup();
    const attentionId = await s.start();
    expect(
      await s.patientData.save({ attentionId, data: data('1994-03-07', 655), userId: 'user-2' }),
    ).toEqual({ ok: false, error: 'ATENCION_NO_ENCONTRADA' });
    expect(await s.count('clinical_event')).toBe(1);
    expect(await s.count('audit_entry')).toBe(0);
  });

  it('answers ATENCION_CERRADA for a closed attention: it is read-only', async () => {
    const s = setup();
    const attentionId = await s.start();
    await (
      await s.database()
    ).run(
      "UPDATE attention SET visit_state = 'CLOSED', closed_at = ?, closed_offset_min = ? WHERE attention_id = ?",
      [OPENED + 1, OFFSET, attentionId],
    );
    expect(
      await s.patientData.save({ attentionId, data: data('1994-03-07', 655), userId: USER }),
    ).toEqual({ ok: false, error: 'ATENCION_CERRADA' });
    expect(await s.count('clinical_event')).toBe(1);
  });

  it.each([
    ['a date in the future of the local calendar', data('2026-12-04', null)],
    ['a date that does not exist', data('1994-02-30', null)],
    ['a date that is not ISO', data('07/03/1994', null)],
    ['an empty date', data('', null)],
    ['a weight of zero', data('1994-03-07', 0)],
    ['a weight above 500 kg', data('1994-03-07', 5001)],
    ['a weight with a fraction of a tenth', data('1994-03-07', 655.5)],
    ['a negative weight', data('1994-03-07', -1)],
  ])('refuses %s and writes nothing', async (_name, invalid) => {
    const s = setup();
    const attentionId = await s.start();
    await expect(
      s.patientData.save({ attentionId, data: invalid, userId: USER }),
    ).rejects.toMatchObject({
      code: 'invalid-input',
    });
    expect(await s.count('clinical_event')).toBe(1);
    expect(await s.count('audit_entry')).toBe(0);
  });

  it('accepts today of the local calendar even when it is already tomorrow in UTC', async () => {
    const s = setup();
    const attentionId = await s.start();
    expect(
      await s.patientData.save({ attentionId, data: data('2026-12-03', null), userId: USER }),
    ).toMatchObject({
      ok: true,
    });
  });

  it('refuses to attribute the change to nobody', async () => {
    const s = setup();
    const attentionId = await s.start();
    await expect(
      s.patientData.save({ attentionId, data: data('1994-03-07', null), userId: '  ' }),
    ).rejects.toMatchObject({ code: 'invalid-input' });
  });
});

describe('PatientDataService.save · all or nothing (CA-E07.4, CA-E07.5, CA-02.8)', () => {
  const unchanged = async (s: Setup, attentionId: string) => {
    expect(await s.count('clinical_event')).toBe(1);
    expect(await s.count('event_start')).toBe(1);
    expect(await s.count('audit_entry')).toBe(0);
    expect(await attentionOf(s, attentionId)).toMatchObject({
      localRevision: 1,
      currentStep: 'P01',
    });
    const rows = await outbox(s);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ payload_revision: 1, status: 'pending' });
  };

  it('leaves no change at all when the pending operation cannot be saved', async () => {
    const s = setup({ recordFails: true });
    const attentionId = await s.start();
    const afterSave = spy();
    await expect(
      s.patientData.save(
        { attentionId, data: data('1994-03-07', 655), userId: USER },
        afterSave.fn,
      ),
    ).rejects.toMatchObject({ code: 'storage' });
    await unchanged(s, attentionId);
    expect(afterSave.state.calls).toBe(0);
  });

  it('leaves no change and no audit when the disk fills up while writing the audit', async () => {
    const control = { diskFullOnAudit: true };
    const s = setup({ control });
    const attentionId = await s.start();
    await expect(
      s.patientData.save({ attentionId, data: data('1994-03-07', 655), userId: USER }),
    ).rejects.toMatchObject({ code: 'storage-full' });
    await unchanged(s, attentionId);
  });

  it('can be retried from the confirmed state once the failure is gone', async () => {
    const control = { diskFullOnAudit: true };
    const s = setup({ control });
    const attentionId = await s.start();
    await expect(
      s.patientData.save({ attentionId, data: data('1994-03-07', 655), userId: USER }),
    ).rejects.toMatchObject({ code: 'storage-full' });
    control.diskFullOnAudit = false;
    expect(
      await s.patientData.save({ attentionId, data: data('1994-03-07', 655), userId: USER }),
    ).toEqual({
      ok: true,
      changed: true,
    });
    expect(await s.count('clinical_event')).toBe(2);
    expect(await s.count('audit_entry')).toBe(2);
    expect(await attentionOf(s, attentionId)).toMatchObject({ localRevision: 2 });
  });

  it('writes nothing if another write changed the attention after it was read', async () => {
    const holder: { s?: Setup } = {};
    const s = setup({
      beforePrepare: async (attentionId) => {
        await holder.s?.services.unitOfWork.run((tx) =>
          tx.exec(
            'UPDATE attention SET local_revision = local_revision + 1 WHERE attention_id = ?',
            [attentionId],
          ),
        );
      },
    });
    holder.s = s;
    const attentionId = await s.start();
    await expect(
      s.patientData.save({ attentionId, data: data('1994-03-07', 655), userId: USER }),
    ).rejects.toMatchObject({ code: 'storage' });
    expect(await s.count('clinical_event')).toBe(1);
    expect(await s.count('audit_entry')).toBe(0);
    // La única diferencia es la revisión que subió el otro escritor.
    expect(await attentionOf(s, attentionId)).toMatchObject({
      localRevision: 2,
      currentStep: 'P01',
    });
  });
});

describe('PatientDataService.load (F3)', () => {
  it('is null for an attention that is not on the device', async () => {
    const s = setup();
    expect(await s.patientData.load('a0000099-0000-4000-8000-000000000000')).toBeNull();
  });

  it('has empty data and no age before the first capture', async () => {
    const s = setup();
    const attentionId = await s.start();
    expect(await s.patientData.load(attentionId)).toEqual({
      data: { birthDate: null, weightTenthsKg: null },
      visitDate: { year: 2026, month: 12, day: 3 },
      ageYears: null,
      editable: true,
    });
  });

  it('gives the current data and the age on the day of the visit', async () => {
    const s = setup();
    const attentionId = await s.start();
    await s.patientData.save({ attentionId, data: data('1994-03-07', 655), userId: USER });
    expect(await s.patientData.load(attentionId)).toMatchObject({
      data: { birthDate: '1994-03-07', weightTenthsKg: 655 },
      ageYears: 32,
      editable: true,
    });
  });

  it('keeps the age of the visit even when the capture is made months later', async () => {
    const s = setup();
    const attentionId = await s.start();
    // Nació el día siguiente a la visita (local): a la visita tenía 54 y seguirá diciendo 54.
    s.advance(200 * 24 * 60 * 60 * 1000);
    await s.patientData.save({ attentionId, data: data('1971-12-04', null), userId: USER });
    expect((await s.patientData.load(attentionId))?.ageYears).toBe(54);
  });

  it('gives the latest data after several changes and says that a closed attention is not editable', async () => {
    const s = setup();
    const attentionId = await s.start();
    await s.patientData.save({ attentionId, data: data('1994-03-07', 655), userId: USER });
    await s.patientData.save({ attentionId, data: data('1994-03-07', null), userId: USER });
    await (
      await s.database()
    ).run(
      "UPDATE attention SET visit_state = 'CLOSED', closed_at = ?, closed_offset_min = ? WHERE attention_id = ?",
      [OPENED + 1, OFFSET, attentionId],
    );
    expect(await s.patientData.load(attentionId)).toMatchObject({
      data: { birthDate: '1994-03-07', weightTenthsKg: null },
      editable: false,
    });
  });
});

describe('PatientDataService · properties', () => {
  const weight = fc.option(fc.integer({ min: 1, max: 5000 }), { nil: null });
  const birth = fc
    .tuple(
      fc.integer({ min: 1900, max: 2025 }),
      fc.integer({ min: 1, max: 12 }),
      fc.integer({ min: 1, max: 28 }),
    )
    .map(
      ([year, month, day]) =>
        `${year.toString()}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`,
    );
  const sequence = fc.array(fc.tuple(birth, weight), { minLength: 1, maxLength: 6 });

  it('P23 · saving the same data twice changes nothing the second time', async () => {
    await fc.assert(
      fc.asyncProperty(birth, weight, async (date, tenths) => {
        const s = setup();
        const attentionId = await s.start();
        await s.patientData.save({ attentionId, data: data(date, tenths), userId: USER });
        const snapshot = [
          await s.count('clinical_event'),
          await s.count('audit_entry'),
          await s.count('outbox'),
        ];
        const revision = (await attentionOf(s, attentionId))?.localRevision;
        const again = await s.patientData.save({
          attentionId,
          data: data(date, tenths),
          userId: USER,
        });
        expect(again).toEqual({ ok: true, changed: false });
        expect([
          await s.count('clinical_event'),
          await s.count('audit_entry'),
          await s.count('outbox'),
        ]).toEqual(snapshot);
        expect((await attentionOf(s, attentionId))?.localRevision).toBe(revision);
      }),
      { numRuns: 20 },
    );
  });

  it('P20 · after any sequence of saves the audit replays to the current data and the body matches the database', async () => {
    await fc.assert(
      fc.asyncProperty(sequence, async (saves) => {
        const s = setup();
        const attentionId = await s.start();
        let effective = 0;
        let current: { birthDate: string | null; weightTenthsKg: number | null } = {
          birthDate: null,
          weightTenthsKg: null,
        };
        for (const [date, tenths] of saves) {
          s.advance();
          const result = await s.patientData.save({
            attentionId,
            data: data(date, tenths),
            userId: USER,
          });
          const changed = current.birthDate !== date || current.weightTenthsKg !== tenths;
          expect(result).toEqual({ ok: true, changed });
          effective += changed ? 1 : 0;
          current = { birthDate: date, weightTenthsKg: tenths };
        }
        const reader = await s.services.reader();
        const chain = await s.repository.startChainOf(reader, attentionId);
        const audit = await s.repository.auditEntriesOf(reader, attentionId);
        expect(patientDataOf(headOfStartChain(chain)!)).toEqual(current);
        expect(replayAudit(audit)).toEqual(auditedValuesOf(current));
        expect(chain).toHaveLength(1 + effective);
        expect((await attentionOf(s, attentionId))?.localRevision).toBe(1 + effective);
        const rows = await outbox(s);
        expect(rows[rows.length - 1]?.payload_revision).toBe(1 + effective);
        expect(rows[rows.length - 1]?.body.atencion.auditoria).toHaveLength(audit.length);
      }),
      { numRuns: 15 },
    );
  });
});
