/**
 * Tests for the clinical flow of the evaluation (HU-03, E-08): review P-03, confirm P-04, the live
 * shock index and the informative notices. What is confirmed is ONE immutable measurement saved with
 * the pending operation in ONE transaction; nothing is saved without a valid set of rules, for a
 * closed or foreign attention, past the cap of 200 or with a value the engine or the server would
 * refuse (CA-03.x, CA-E08.x).
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import { createMotorAdapter } from '../../../../src/core/motor';
import {
  stepOfScreen,
  type EvaluationInput,
} from '../../../../src/features/atencion/application/clinical-flow-service';
import {
  EMPTY_DRAFT,
  MAX_MEASUREMENTS,
  type EvaluationDraft,
} from '../../../../src/features/atencion/domain';
import { snapshotOfRecords } from '../../../../src/features/atencion/infrastructure/attention-change';
import { buildAttentionBody } from '../../../../src/features/offline/domain/canonical-body';
import { PORT, RULES } from '../../../core/motor/support';
import { recordsFor } from '../../../support/attention-fixtures';
import {
  OFFSET,
  OPENED,
  setup,
  UNAVAILABLE,
  USER,
  type Setup,
} from '../../../support/clinical-flow-setup';
import { completeDraft, measurementFor } from '../../../support/measurement-fixtures';

// 90/60, FC 120, 1 200 mL: diagnóstico positivo, IC 1,33 y estadio II (ver los umbrales del motor).
const positive = (overrides = {}) =>
  completeDraft({ bleedingMl: 1200, systolic: 90, diastolic: 60, heartRate: 120, ...overrides });

const input = (
  attentionId: string,
  draft: EvaluationDraft = positive(),
  confirmations: EvaluationInput['confirmations'] = {},
  userId = USER,
): EvaluationInput => ({ attentionId, userId, draft, confirmations });

const attentionOf = async (s: Setup, attentionId: string) =>
  s.repository.find(await s.services.reader(), attentionId);

const measurementsOf = async (s: Setup, attentionId: string) =>
  s.repository.measurementsOf(await s.services.reader(), attentionId);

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

const spy = () => {
  const state = { calls: 0 };
  return {
    state,
    fn: () => {
      state.calls += 1;
    },
  };
};

// Guarda `total` mediciones directamente, para llegar al tope sin pasar por el motor 200 veces.
const seedMeasurements = async (s: Setup, attentionId: string, total: number): Promise<void> => {
  for (let seq = 1; seq <= total; seq += 1) {
    const current = (await attentionOf(s, attentionId))!;
    await s.services.unitOfWork.run((tx) =>
      s.repository.appendMeasurement(tx, {
        attentionId,
        expectedRevision: current.localRevision,
        nextStep: current.currentStep,
        measurement: {
          ...measurementFor({ seq, occurredAt: OPENED + seq * 1_000 }),
          attentionId,
        },
      }),
    );
  }
};

describe('confirm · a valid evaluation', () => {
  it('saves one measurement with the rules version and moves the attention to the screen of the engine', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    const before = (await attentionOf(s, attentionId))!;
    const result = await s.flow.confirm(input(attentionId));
    expect(result).toMatchObject({
      ok: true,
      next: 'P-05',
      derived: { shockIndex: 1.33, diagnosticPositive: true, calculatedStage: 2, massive: false },
    });
    const saved = await measurementsOf(s, attentionId);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      class: 'HPP_MEDICION',
      eventId: result.ok ? result.measurementId : '',
      userId: USER,
      occurredAt: s.clockState.now,
      offsetMin: OFFSET,
      bleedingMl: 1200,
      systolic: 90,
      diastolic: 60,
      heartRate: 120,
      rulesVersion: PORT.rulesVersion,
    });
    expect(await attentionOf(s, attentionId)).toMatchObject({
      localRevision: before.localRevision + 1,
      currentStep: 'P05',
    });
  });

  it('keeps what was typed and the rules version, never the IC or the result (D3-02)', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await s.flow.confirm(input(attentionId));
    const [saved] = await measurementsOf(s, attentionId);
    const keys = Object.keys(saved ?? {});
    expect(keys.filter((key) => /shock|^ic$|result|diagnos|stage/i.test(key))).toEqual([]);
    expect(keys).toEqual(expect.arrayContaining(['rulesVersion', 'bleedingMl', 'heartRate']));
  });

  it('saves a minimal evaluation (only the five required fields)', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    const result = await s.flow.confirm(
      input(attentionId, {
        ...EMPTY_DRAFT,
        bleedingMl: 200,
        bleedingTime: 'TWO_HOURS_OR_MORE',
        systolic: 120,
        diastolic: 80,
        heartRate: 75,
      }),
    );
    expect(result.ok).toBe(true);
    expect(await measurementsOf(s, attentionId)).toHaveLength(1);
  });

  it('queues one operation that carries the whole body: what is saved is what travels (D3-22)', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await s.flow.confirm(input(attentionId));
    s.advance();
    await s.flow.confirm(input(attentionId, positive({ bleedingMl: 1500, heartRate: 130 })));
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
    const last = rows[rows.length - 1]!;
    expect(last.body).toEqual(rebuilt);
    expect(last.payload_revision).toBe(attention.localRevision);
    const measured = last.body.atencion.eventos.filter((event) => event.clase === 'HPP_MEDICION');
    expect(measured).toHaveLength(2);
    // La primera confirmó la HPP (P-05); la segunda ya es de una HPP confirmada y sigue al estadio (P-07).
    expect(last.body.atencion.pasoActual).toBe('P07');
    expect((await attentionOf(s, attentionId))?.currentStep).toBe('P07');
  });

  it('keeps every measurement in order of time', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await s.flow.confirm(input(attentionId, positive({ bleedingMl: 800 })));
    s.advance();
    await s.flow.confirm(input(attentionId, positive({ bleedingMl: 1600 })));
    const saved = await measurementsOf(s, attentionId);
    expect(saved.map((event) => event.bleedingMl)).toEqual([800, 1600]);
    expect(saved[0]!.occurredAt).toBeLessThan(saved[1]!.occurredAt);
  });

  it('asks for the sync pass once, after the commit', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    const afterSave = spy();
    await s.flow.confirm(input(attentionId), afterSave.fn);
    expect(afterSave.state.calls).toBe(1);
  });

  it('keeps what was saved if the request for the sync pass fails (CA-E08.5)', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    const result = await s.flow.confirm(input(attentionId), () => {
      throw new Error('el motor de envío no responde');
    });
    expect(result.ok).toBe(true);
    expect(await measurementsOf(s, attentionId)).toHaveLength(1);
  });

  it('does not ask for the sync pass when nothing was saved', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    const afterSave = spy();
    await s.flow.confirm(input(attentionId, EMPTY_DRAFT), afterSave.fn);
    expect(afterSave.state.calls).toBe(0);
  });
});

describe('confirm · one transaction (CA-03.12)', () => {
  it('leaves nothing if queueing the operation fails', async () => {
    const s = setup({ recordFails: true });
    const attentionId = await s.startWithPatient();
    const before = (await attentionOf(s, attentionId))!;
    const events = await s.count('clinical_event');
    const queued = await s.count('outbox');
    await expect(s.flow.confirm(input(attentionId))).rejects.toThrow();
    expect(await measurementsOf(s, attentionId)).toHaveLength(0);
    expect(await s.count('clinical_event')).toBe(events);
    expect(await s.count('outbox')).toBe(queued);
    expect(await attentionOf(s, attentionId)).toEqual(before);
  });

  it('leaves nothing if the measurement detail cannot be written (disk full)', async () => {
    const control = { failMeasurementInsert: false };
    const s = setup({ control });
    const attentionId = await s.startWithPatient();
    const before = (await attentionOf(s, attentionId))!;
    const events = await s.count('clinical_event');
    const queued = await s.count('outbox');
    control.failMeasurementInsert = true;
    await expect(s.flow.confirm(input(attentionId))).rejects.toMatchObject({
      code: 'storage-full',
    });
    control.failMeasurementInsert = false;
    expect(await s.count('clinical_event')).toBe(events);
    expect(await s.count('event_measurement')).toBe(0);
    expect(await s.count('outbox')).toBe(queued);
    expect(await attentionOf(s, attentionId)).toEqual(before);
    // Con espacio otra vez, la misma evaluación se guarda.
    expect((await s.flow.confirm(input(attentionId))).ok).toBe(true);
  });

  it('does not call the sync request when the save fails', async () => {
    const s = setup({ recordFails: true });
    const attentionId = await s.startWithPatient();
    const afterSave = spy();
    await expect(s.flow.confirm(input(attentionId), afterSave.fn)).rejects.toThrow();
    expect(afterSave.state.calls).toBe(0);
  });
});

describe('confirm · what it refuses', () => {
  it('is ATENCION_NO_ENCONTRADA for an attention that is not on this device', async () => {
    const s = setup();
    expect(await s.flow.confirm(input('a0000099-0000-4000-8000-000000000000'))).toEqual({
      ok: false,
      error: 'ATENCION_NO_ENCONTRADA',
    });
  });

  it('treats the attention of another user of the device as not found and touches nothing', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    expect(await s.flow.confirm(input(attentionId, positive(), {}, 'user-2'))).toEqual({
      ok: false,
      error: 'ATENCION_NO_ENCONTRADA',
    });
    expect(await measurementsOf(s, attentionId)).toHaveLength(0);
  });

  it('is ATENCION_CERRADA for a closed attention', async () => {
    const s = setup();
    const records = recordsFor({ n: 5 });
    await s.services.unitOfWork.run((tx) =>
      s.repository.insertNew(tx, {
        ...records,
        attention: {
          ...records.attention,
          visitState: 'CLOSED',
          closedAt: OPENED + 1,
          closedOffsetMin: OFFSET,
        },
      }),
    );
    expect(await s.flow.confirm(input(records.attention.attentionId))).toEqual({
      ok: false,
      error: 'ATENCION_CERRADA',
    });
  });

  it('is DATOS_PACIENTE_INCOMPLETOS while the date of birth is missing', async () => {
    const s = setup();
    const started = await s.attentions.start({ level: 'LOW', userId: USER });
    if (!started.ok) throw new Error('should start');
    expect(await s.flow.confirm(input(started.attentionId))).toEqual({
      ok: false,
      error: 'DATOS_PACIENTE_INCOMPLETOS',
    });
    expect(await measurementsOf(s, started.attentionId)).toHaveLength(0);
  });

  it('is LIMITE_DE_MEDICIONES at 200 measurements and keeps the 200', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await seedMeasurements(s, attentionId, MAX_MEASUREMENTS - 1);
    expect((await s.flow.confirm(input(attentionId))).ok).toBe(true);
    expect(await measurementsOf(s, attentionId)).toHaveLength(MAX_MEASUREMENTS);
    expect(await s.flow.confirm(input(attentionId))).toEqual({
      ok: false,
      error: 'LIMITE_DE_MEDICIONES',
    });
    expect(await measurementsOf(s, attentionId)).toHaveLength(MAX_MEASUREMENTS);
  });

  it('is REGLAS_NO_DISPONIBLES without a valid set of rules and saves nothing (CA-E08.7)', async () => {
    const s = setup({ motor: () => UNAVAILABLE });
    const attentionId = await s.startWithPatient();
    const afterSave = spy();
    expect(await s.flow.confirm(input(attentionId), afterSave.fn)).toEqual({
      ok: false,
      error: 'REGLAS_NO_DISPONIBLES',
    });
    expect(await measurementsOf(s, attentionId)).toHaveLength(0);
    expect(afterSave.state.calls).toBe(0);
  });

  it.each([
    ['empty', ''],
    ['blank', '   '],
    ['too long for the server', 'v'.repeat(61)],
  ])('is REGLAS_NO_DISPONIBLES when the rules version is %s', async (_name, version) => {
    const motor = { ...PORT, rulesVersion: version };
    const s = setup({ motor: () => ({ status: 'ready', motor }) });
    const attentionId = await s.startWithPatient();
    expect(await s.flow.confirm(input(attentionId))).toEqual({
      ok: false,
      error: 'REGLAS_NO_DISPONIBLES',
    });
    expect(await measurementsOf(s, attentionId)).toHaveLength(0);
  });

  it('refuses to attribute the measurement to nobody', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await expect(s.flow.confirm(input(attentionId, positive(), {}, '  '))).rejects.toMatchObject({
      code: 'invalid-input',
    });
  });
});

describe('confirm · an evaluation the engine or the server would refuse (EVALUACION_INVALIDA)', () => {
  it('lists the required fields that are empty and saves nothing', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    const result = await s.flow.confirm(input(attentionId, EMPTY_DRAFT));
    expect(result).toMatchObject({ ok: false, error: 'EVALUACION_INVALIDA' });
    if (result.ok || result.error !== 'EVALUACION_INVALIDA') throw new Error('unexpected');
    expect([...result.issues.missing].sort()).toEqual(
      ['bleedingMl', 'bleedingTime', 'diastolic', 'heartRate', 'systolic'].sort(),
    );
    expect(await measurementsOf(s, attentionId)).toHaveLength(0);
  });

  it('flags a diastolic that is not lower than the systolic', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    const result = await s.flow.confirm(
      input(attentionId, positive({ systolic: 80, diastolic: 90 })),
    );
    if (result.ok || result.error !== 'EVALUACION_INVALIDA') throw new Error('unexpected');
    expect(result.issues.crossError).toBe(true);
    expect(await measurementsOf(s, attentionId)).toHaveLength(0);
  });

  it('asks for the confirmation of an out-of-range value and saves nothing until it arrives', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    const result = await s.flow.confirm(input(attentionId, positive({ bleedingMl: 3500 })));
    if (result.ok || result.error !== 'EVALUACION_INVALIDA') throw new Error('unexpected');
    expect(result.issues.rangeWarnings).toEqual([
      { field: 'bleedingMl', value: 3500, text: expect.stringContaining('3500') },
    ]);
    expect(await measurementsOf(s, attentionId)).toHaveLength(0);
  });

  it('saves the out-of-range value once the user confirmed that very value', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    const draft = positive({ bleedingMl: 3500 });
    const result = await s.flow.confirm(input(attentionId, draft, { volumen_sangrado: 3500 }));
    expect(result.ok).toBe(true);
    expect((await measurementsOf(s, attentionId))[0]?.bleedingMl).toBe(3500);
  });

  it('does not accept a confirmation given for another value', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    const result = await s.flow.confirm(
      input(attentionId, positive({ bleedingMl: 3600 }), { volumen_sangrado: 3500 }),
    );
    expect(result).toMatchObject({ ok: false, error: 'EVALUACION_INVALIDA' });
  });

  it('blocks a value over an absolute ceiling even if it was confirmed (D3-12)', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    const draft = positive({ bleedingMl: 10_001 });
    const result = await s.flow.confirm(input(attentionId, draft, { volumen_sangrado: 10_001 }));
    if (result.ok || result.error !== 'EVALUACION_INVALIDA') throw new Error('unexpected');
    expect(result.issues.ceilings).toEqual([
      { field: 'bleedingMl', limit: 'max', bound: 10_000, unit: 'mL' },
    ]);
    expect(await measurementsOf(s, attentionId)).toHaveLength(0);
  });
});

describe('review · P-03 to P-04 without writing', () => {
  it('passes a valid evaluation with the IC that the rules give', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    expect(await s.flow.review(input(attentionId))).toEqual({ ok: true, shockIndex: 1.33 });
  });

  it('writes nothing', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    const before = (await attentionOf(s, attentionId))!;
    const queued = await s.count('outbox');
    await s.flow.review(input(attentionId));
    expect(await measurementsOf(s, attentionId)).toHaveLength(0);
    expect(await s.count('outbox')).toBe(queued);
    expect(await attentionOf(s, attentionId)).toEqual(before);
  });

  it('reports what is wrong, field by field', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    const result = await s.flow.review(input(attentionId, EMPTY_DRAFT));
    if (result.ok || result.kind !== 'invalid') throw new Error('unexpected');
    expect(result.issues.missing).toContain('bleedingMl');
    expect(result.issues.messages.length).toBeGreaterThan(0);
  });

  it('shows the warning with the value, the unit and the range, and drops it once confirmed', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    const draft = positive({ systolic: 20, diastolic: 10 });
    const first = await s.flow.review(input(attentionId, draft));
    if (first.ok || first.kind !== 'invalid') throw new Error('unexpected');
    expect(first.issues.rangeWarnings.map((item) => item.field).sort()).toEqual([
      'diastolic',
      'systolic',
    ]);
    const second = await s.flow.review(input(attentionId, draft, { tas: 20, tad: 10 }));
    expect(second.ok).toBe(true);
  });

  it('reports the ceilings as blocking issues', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    const result = await s.flow.review(input(attentionId, positive({ heartRate: 301 })));
    if (result.ok || result.kind !== 'invalid') throw new Error('unexpected');
    expect(result.issues.ceilings.map((item) => item.field)).toEqual(['heartRate']);
  });

  it('is unavailable without rules', async () => {
    const s = setup({ motor: () => UNAVAILABLE });
    const attentionId = await s.startWithPatient();
    expect(await s.flow.review(input(attentionId))).toEqual({ ok: false, kind: 'unavailable' });
  });

  it.each([
    ['unknown attention', 'a0000099-0000-4000-8000-000000000000', 'ATENCION_NO_ENCONTRADA'],
  ])('answers %s with its error', async (_name, id, error) => {
    const s = setup();
    expect(await s.flow.review(input(id))).toEqual({ ok: false, kind: 'attention', error });
  });
});

describe('previewShockIndex (CA-03.4)', () => {
  const s = setup();

  it.each([
    [110, 100, 1.1],
    [120, 90, 1.33],
    [60, 120, 0.5],
  ])('gives %i ÷ %i = %f with two decimals', (heartRate, systolic, expected) => {
    expect(s.flow.previewShockIndex(heartRate, systolic)).toBe(expected);
  });

  it.each([
    [null, 100],
    [100, null],
    [null, null],
    [100, 0],
    [0, 100],
    [100, -5],
    [100.5, 90],
  ])('is empty for FC %s and TAS %s', (heartRate, systolic) => {
    expect(s.flow.previewShockIndex(heartRate, systolic)).toBeNull();
  });

  it('is empty without rules', () => {
    const none = setup({ motor: () => UNAVAILABLE });
    expect(none.flow.previewShockIndex(110, 100)).toBeNull();
  });

  it('is the same IC that the rules compute when the evaluation is confirmed', async () => {
    const live = await (async () => {
      const t = setup();
      const attentionId = await t.startWithPatient();
      const result = await t.flow.confirm(
        input(attentionId, positive({ heartRate: 117, systolic: 91 })),
      );
      return { result, preview: t.flow.previewShockIndex(117, 91) };
    })();
    expect(live.result.ok && live.result.derived.shockIndex).toBe(live.preview);
  });
});

describe('showEvaluation · informative notices of P-03', () => {
  it('gives no notice for a measurement with the graduated bag', () => {
    const s = setup();
    expect(s.flow.showEvaluation(positive({ method: 'GRADUATED_BAG' }))).toEqual({
      ok: true,
      notices: [],
    });
  });

  it('is unavailable without rules', () => {
    const s = setup({ motor: () => UNAVAILABLE });
    expect(s.flow.showEvaluation(positive())).toEqual({ ok: false, kind: 'unavailable' });
  });
});

describe('stepOfScreen', () => {
  it.each([
    ['P-05', 'P03', 'P05'],
    ['P-07', null, 'P07'],
  ])('turns the screen %s into the step %s', (screen, current, expected) => {
    expect(stepOfScreen(screen, current)).toBe(expected);
  });

  it('keeps the current step when the screen does not fit the pattern of the server', () => {
    expect(stepOfScreen('P 05!', 'P03')).toBe('P03');
    expect(stepOfScreen(`P-${'9'.repeat(45)}`, 'P03')).toBe('P03');
  });
});

describe('the rules used by the tests are the bundled ones', () => {
  it('gives the version of the rules as the version of the measurement', () => {
    expect(PORT.rulesVersion).toBe(RULES.parametros.version);
    expect(createMotorAdapter(RULES, 'x').rulesVersion).toBe(RULES.parametros.version);
  });
});
