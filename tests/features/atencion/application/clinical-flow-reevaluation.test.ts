/**
 * Tests for the reevaluation of the clinical flow (HU-06, CA-06.1 to CA-06.9) and for the history of
 * P-13 (E-09, CA-E09.1 to CA-E09.6) over the SQLite double: the evaluation that saves a new
 * measurement, the screen the rules go back to (the one the reevaluation started from), the stage
 * that never goes down (MSG-12), the stage that goes up (MSG-11 and P-07), the first confirmation
 * that is not a reevaluation, and the history that is calculated from what is saved. The rules are
 * the engine's; nothing here decides a stage.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import rules from '../../../../src/core/motor/engine/reglas/reglas_hpp.json';
import type { EvaluationDraft } from '../../../../src/features/atencion/domain';
import { READY, setup, UNAVAILABLE, USER, type Setup } from '../../../support/clinical-flow-setup';
import { completeDraft } from '../../../support/measurement-fixtures';

// IC exacto con dos decimales: FC y TAS con TAS 100 (IC = FC / 100).
const ic = (value: number) => ({
  heartRate: Math.round(value * 100),
  systolic: 100,
  diastolic: 60,
});

// 600 mL con el tono anormal confirman por A y dan estadio II por volumen; el IC decide hacia arriba
// o hacia abajo (0,80 estadio I, 1,10 estadio II, 1,50 estadio III).
const withIc = (value: number): EvaluationDraft =>
  completeDraft({ bleedingMl: 600, abnormalUterineTone: true, ...ic(value) });

const NOT_MET = completeDraft({
  bleedingMl: 100,
  abnormalUterineTone: false,
  systolic: 110,
  diastolic: 70,
  heartRate: 80,
});

const confirm = (
  s: Setup,
  attentionId: string,
  draft: EvaluationDraft,
  returnScreen?: string | null,
) => {
  s.advance();
  return s.flow.confirm({ attentionId, userId: USER, draft, confirmations: {}, returnScreen });
};

// Una atención con la HPP ya confirmada en estadio II (la primera evaluación, que va a P-05).
const confirmedAtStageTwo = async () => {
  const s = setup();
  const attentionId = await s.startWithPatient();
  const first = await confirm(s, attentionId, withIc(1.1));
  return { s, attentionId, first };
};

const stepOf = async (s: Setup, attentionId: string) =>
  (await s.repository.find(await s.services.reader(), attentionId))?.currentStep;

const countMeasurements = async (s: Setup, attentionId: string) =>
  (await s.repository.measurementsOf(await s.services.reader(), attentionId)).length;

describe('confirm · the first confirmation is not a reevaluation (CA-06.6)', () => {
  it('goes to the result P-05, with the stage of the engine and no notice', async () => {
    const { first } = await confirmedAtStageTwo();
    expect(first).toMatchObject({
      ok: true,
      next: 'P-05',
      notices: [],
      derived: { stageBefore: null, stageAfter: 2, firstConfirmation: true },
    });
  });

  it('is not changed by an origin that the person does not have yet', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    const result = await confirm(s, attentionId, withIc(1.1), 'P-06');
    expect(result).toMatchObject({ ok: true, next: 'P-05', notices: [] });
  });
});

describe('confirm · a reevaluation with a lower stage (CA-06.3, MSG-12)', () => {
  it('keeps the stage of the attention, says MSG-12 and goes back to the screen it started from', async () => {
    const { s, attentionId } = await confirmedAtStageTwo();
    const result = await confirm(s, attentionId, withIc(0.8), 'P-06');
    expect(result).toMatchObject({
      ok: true,
      next: 'P-06',
      derived: {
        calculatedStage: 1,
        stageBefore: 2,
        stageAfter: 2,
        firstConfirmation: false,
      },
      notices: [
        {
          id: 'MSG-12',
          text: 'La nueva medición corresponde a Estadio I; la atención se mantiene en Estadio II.',
        },
      ],
    });
  });

  it('says the notice with the text of the rules, not a copy in the app', async () => {
    const { s, attentionId } = await confirmedAtStageTwo();
    const result = await confirm(s, attentionId, withIc(0.8), 'P-05');
    const template = (rules.mensajes as unknown as Record<string, { texto: string }>)['MSG-12']!
      .texto;
    expect(result.ok && result.notices[0]?.text).toBe(
      template.replace('{x}', 'I').replace('{y}', 'II'),
    );
  });

  it('saves the measurement as any other, and the attention goes to the step of that screen', async () => {
    const { s, attentionId } = await confirmedAtStageTwo();
    await confirm(s, attentionId, withIc(0.8), 'P-06');
    expect(await countMeasurements(s, attentionId)).toBe(2);
    expect(await stepOf(s, attentionId)).toBe('P06');
  });

  it('keeps the stage of the attention on the next reading: the stage never goes down', async () => {
    const { s, attentionId } = await confirmedAtStageTwo();
    await confirm(s, attentionId, withIc(0.8), 'P-06');
    const severity = await s.flow.loadSeverity(attentionId, USER);
    expect(severity.ok && severity.view.severity?.stage).toBe(2);
  });
});

describe('confirm · a reevaluation with the same stage (CA-06.4)', () => {
  it.each(['P-05', 'P-06', 'P-07', 'P-13'])(
    'goes back to %s, the screen it started from, with no notice',
    async (screen) => {
      const { s, attentionId } = await confirmedAtStageTwo();
      const result = await confirm(s, attentionId, withIc(1.1), screen);
      expect(result).toMatchObject({ ok: true, next: screen, notices: [] });
    },
  );

  it('does not call it a first confirmation', async () => {
    const { s, attentionId } = await confirmedAtStageTwo();
    const result = await confirm(s, attentionId, withIc(1.1), 'P-06');
    expect(result.ok && result.derived.firstConfirmation).toBe(false);
  });
});

describe('confirm · a reevaluation with a higher stage (CA-06.2, MSG-11)', () => {
  it('goes to the management P-07 and says MSG-11 with the new stage, whatever the origin', async () => {
    const { s, attentionId } = await confirmedAtStageTwo();
    const result = await confirm(s, attentionId, withIc(1.5), 'P-05');
    expect(result).toMatchObject({
      ok: true,
      next: 'P-07',
      derived: { calculatedStage: 3, stageBefore: 2, stageAfter: 3 },
      notices: [{ id: 'MSG-11', text: 'Estadio III. Inicie manejo inmediato.' }],
    });
    expect(await stepOf(s, attentionId)).toBe('P07');
  });

  it('raises the stage of the attention on the next reading', async () => {
    const { s, attentionId } = await confirmedAtStageTwo();
    await confirm(s, attentionId, withIc(1.5), 'P-06');
    const severity = await s.flow.loadSeverity(attentionId, USER);
    expect(severity.ok && severity.view.severity?.stage).toBe(3);
  });
});

describe('confirm · a reevaluation that does not meet the definition (N-12)', () => {
  it('saves it, keeps the diagnosis and goes back to the origin with no notice', async () => {
    const { s, attentionId } = await confirmedAtStageTwo();
    const result = await confirm(s, attentionId, NOT_MET, 'P-06');
    expect(result).toMatchObject({ ok: true, next: 'P-06', derived: { stageAfter: 2 } });
    expect(await countMeasurements(s, attentionId)).toBe(2);
    const diagnosis = await s.flow.loadDiagnosis(attentionId, USER);
    expect(diagnosis.ok && diagnosis.view.diagnosis?.result).toBe('CONFIRMED');
  });
});

describe('confirm · every reevaluation is a new measurement (CA-06.1, CA-06.9)', () => {
  it('keeps the earlier measurements as they were and adds the new one with its time', async () => {
    const { s, attentionId } = await confirmedAtStageTwo();
    const before = await s.repository.measurementsOf(await s.services.reader(), attentionId);
    await confirm(s, attentionId, withIc(0.8), 'P-06');
    const after = await s.repository.measurementsOf(await s.services.reader(), attentionId);
    expect(after).toHaveLength(2);
    expect(after[0]).toEqual(before[0]);
    expect(after[1]!.occurredAt).toBeGreaterThan(after[0]!.occurredAt);
  });

  it('keeps several reevaluations in order of time, each with its pending operation, with no network', async () => {
    const { s, attentionId } = await confirmedAtStageTwo();
    await confirm(s, attentionId, withIc(0.8), 'P-06');
    await confirm(s, attentionId, withIc(1.1), 'P-06');
    await confirm(s, attentionId, withIc(1.5), 'P-06');
    const saved = await s.repository.measurementsOf(await s.services.reader(), attentionId);
    expect(saved.map((event) => event.heartRate)).toEqual([110, 80, 110, 150]);
    const times = saved.map((event) => event.occurredAt);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    const rows = await (
      await s.database()
    ).all<{ operation: string; status: string; payload: string }>(
      'SELECT operation, status, payload FROM outbox ORDER BY seq',
    );
    const last = JSON.parse(rows[rows.length - 1]!.payload) as {
      atencion: { eventos: { clase: string }[] };
    };
    expect(last.atencion.eventos.filter((event) => event.clase === 'HPP_MEDICION')).toHaveLength(4);
    expect(rows.every((row) => row.status === 'pending')).toBe(true);
  });
});

describe('confirm · limits of the stage in a reevaluation (CA-06.7)', () => {
  it.each([
    [1.4, 2],
    [1.41, 3],
    [0.99, 1],
    [1.0, 2],
  ] as const)(
    'with IC %f the stage that the reevaluation calculates is %i',
    async (value, stage) => {
      const { s, attentionId } = await confirmedAtStageTwo();
      const result = await confirm(s, attentionId, withIc(value), 'P-06');
      expect(result.ok && result.derived.calculatedStage).toBe(stage);
    },
  );
});

describe('the stage cannot be changed by hand (CA-06.8, V-21)', () => {
  it('has no operation of the service that sets or edits the stage', async () => {
    const s = setup();
    const writers = Object.keys(s.flow).filter(
      (name) =>
        /set|change|edit|update|lower|raise/i.test(name) && /stage|estadio|severity/i.test(name),
    );
    expect(writers).toEqual([]);
  });
});

describe('confirm · no origin after the confirmation', () => {
  it('goes back to the result P-05, where the rules fall back to', async () => {
    const { s, attentionId } = await confirmedAtStageTwo();
    const result = await confirm(s, attentionId, withIc(1.1));
    expect(result).toMatchObject({ ok: true, next: 'P-05', notices: [] });
    expect(await stepOf(s, attentionId)).toBe('P05');
  });

  it('treats a null origin the same way', async () => {
    const { s, attentionId } = await confirmedAtStageTwo();
    expect(await confirm(s, attentionId, withIc(1.1), null)).toMatchObject({
      ok: true,
      next: 'P-05',
    });
  });

  it('leaves the screen of the rules while the HPP is not confirmed (the engine decides)', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    const result = await confirm(s, attentionId, NOT_MET);
    expect(result).toMatchObject({ ok: true, next: 'P-05', derived: { firstConfirmation: false } });
  });
});

describe('confirm · the origin is only a screen of the engine, never saved', () => {
  it('keeps the origin out of the saved measurement and the queued body', async () => {
    const { s, attentionId } = await confirmedAtStageTwo();
    await confirm(s, attentionId, withIc(0.8), 'P-06');
    const measurements = await s.repository.measurementsOf(await s.services.reader(), attentionId);
    expect(JSON.stringify(measurements)).not.toMatch(/P-06|pantalla|retorno|return/i);
  });
});

describe('loadHistory (E-09)', () => {
  it('has no rows for an attention without measurements, and does not need the rules', async () => {
    const s = setup({ motor: () => UNAVAILABLE });
    const attentionId = await s.startWithPatient();
    expect(await s.flow.loadHistory(attentionId, USER)).toEqual({
      ok: true,
      view: { history: { rows: [], steps: [] }, open: true },
    });
  });

  it('lists every saved measurement, the most recent first, with the result and stage of each', async () => {
    const { s, attentionId } = await confirmedAtStageTwo();
    await confirm(s, attentionId, withIc(0.8), 'P-06');
    await confirm(s, attentionId, NOT_MET, 'P-06');
    const result = await s.flow.loadHistory(attentionId, USER);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const { rows } = result.view.history;
    expect(rows.map((row) => row.number)).toEqual([3, 2, 1]);
    expect(rows.map((row) => row.result)).toEqual(['NOT_MET', 'MET', 'MET']);
    expect(rows.map((row) => row.stage)).toEqual([1, 1, 2]);
    expect(rows.map((row) => row.shockIndex)).toEqual([0.73, 0.8, 1.1]);
    expect(result.view.open).toBe(true);
  });

  it('is the same read after the phone restarts: it is calculated, not stored', async () => {
    const { s, attentionId } = await confirmedAtStageTwo();
    await confirm(s, attentionId, withIc(1.5), 'P-06');
    const first = await s.flow.loadHistory(attentionId, USER);
    const second = await s.flow.loadHistory(attentionId, USER);
    expect(second).toEqual(first);
  });

  it('says the rules are not available when there are measurements and no valid rules', async () => {
    const control = { current: false };
    const s = setup({ motor: () => (control.current ? UNAVAILABLE : READY) });
    const attentionId = await s.startWithPatient();
    await confirm(s, attentionId, withIc(1.1));
    control.current = true;
    expect(await s.flow.loadHistory(attentionId, USER)).toEqual({
      ok: false,
      error: 'REGLAS_NO_DISPONIBLES',
    });
  });

  it('says the attention was not found for another user or an unknown id', async () => {
    const { s, attentionId } = await confirmedAtStageTwo();
    expect(await s.flow.loadHistory(attentionId, 'user-2')).toEqual({
      ok: false,
      error: 'ATENCION_NO_ENCONTRADA',
    });
    expect(await s.flow.loadHistory('a0000099-0000-4000-8000-000000000000', USER)).toEqual({
      ok: false,
      error: 'ATENCION_NO_ENCONTRADA',
    });
  });

  it('keeps reading a closed attention, as read-only (CA-E09.6)', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await confirm(s, attentionId, NOT_MET);
    const closed = await s.flow.closeAttention({ attentionId, userId: USER });
    expect(closed.ok).toBe(true);
    const result = await s.flow.loadHistory(attentionId, USER);
    expect(result.ok && result.view.open).toBe(false);
    expect(result.ok && result.view.history.rows).toHaveLength(1);
  });
});
