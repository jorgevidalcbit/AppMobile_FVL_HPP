/**
 * Tests for reading the header facts of an attention over the SQLite double: the attention and its
 * start event, nothing for an attention that is not on the device, and a header built from them.
 * Since HU-07 it also reads the stage that the rules give with the saved measurements.
 *
 * @author Jorge Vidal Orozco
 * @version 1.2.0
 */

import type { MotorState } from '../../../../src/core/motor';
import { loadHeaderFacts } from '../../../../src/features/atencion/application/header-facts';
import { buildHeader } from '../../../../src/features/atencion/domain';
import { PORT } from '../../../core/motor/support';
import { recordsFor, setupAttentionStore } from '../../../support/attention-fixtures';
import { completeDraft, measurementFor } from '../../../support/measurement-fixtures';

const NO_RULES: MotorState = { status: 'unavailable', problems: [] };

type Store = ReturnType<typeof setupAttentionStore>;

const load = (s: Store, motor: () => MotorState = () => NO_RULES) =>
  loadHeaderFacts({ repository: s.repository, reader: s.reader, motor });

// Guarda una medición de la atención `n` (la misma de `recordsFor`) como lo hace la confirmación.
const addMeasurement = async (
  s: Store,
  n: number,
  seq: number,
  occurredAt: number,
  draft = completeDraft(),
): Promise<void> => {
  const attentionId = recordsFor({ n }).attention.attentionId;
  const current = (await s.repository.find(await s.reader(), attentionId))!;
  await s.services.unitOfWork.run((tx) =>
    s.repository.appendMeasurement(tx, {
      attentionId,
      expectedRevision: current.localRevision,
      nextStep: 'P05',
      measurement: measurementFor({ attentionN: n, seq, occurredAt, draft }),
    }),
  );
};

const headerOf = async (s: Store, n: number, motor?: () => MotorState) => {
  const facts = await load(s, motor)(recordsFor({ n }).attention.attentionId);
  return buildHeader({
    attention: facts!.attention,
    events: facts!.events,
    syncState: 'saved',
    now: 9_000_000,
    derivedStage: facts!.stage,
  });
};

describe('loadHeaderFacts', () => {
  it('reads the attention and its start event', async () => {
    const s = setupAttentionStore();
    const records = recordsFor({ n: 1, complexity: 'MEDIUM_HIGH' });
    await s.save(records);
    const facts = await load(s)(records.attention.attentionId);
    expect(facts?.attention).toEqual(records.attention);
    expect(facts?.events).toHaveLength(1);
    expect(facts?.events[0]).toMatchObject({ class: 'HPP_INICIO', complexity: 'MEDIUM_HIGH' });
  });

  it('is null for an attention that is not on this device', async () => {
    const s = setupAttentionStore();
    expect(await load(s)('a0000099-0000-4000-8000-000000000000')).toBeNull();
  });

  it('gives a header with the level and the code from what was saved', async () => {
    const s = setupAttentionStore();
    const records = recordsFor({ n: 2, complexity: 'LOW' });
    await s.save(records);
    const facts = await load(s)(records.attention.attentionId);
    expect(facts).not.toBeNull();
    const view = buildHeader({
      attention: facts!.attention,
      events: facts!.events,
      syncState: 'saved',
      now: 5_000,
    });
    expect(view).toMatchObject({
      attentionId: records.attention.attentionId,
      code: 'HPP-A000-0002',
      level: 'LOW',
      syncState: 'saved',
      closed: false,
      ic: null,
      volumeMl: null,
      stage: null,
      stopwatch: null,
      actions: [],
    });
  });

  it('shows a closed attention as closed', async () => {
    const s = setupAttentionStore();
    const records = recordsFor({ n: 3 });
    await s.save({
      ...records,
      attention: {
        ...records.attention,
        visitState: 'CLOSED',
        closedAt: 9_000,
        closedOffsetMin: -300,
      },
    });
    const facts = await load(s)(records.attention.attentionId);
    expect(
      buildHeader({
        attention: facts!.attention,
        events: facts!.events,
        syncState: 'synced',
        now: 10_000,
      }).closed,
    ).toBe(true);
  });

  it('does not mix the facts of two attentions', async () => {
    const s = setupAttentionStore();
    const first = recordsFor({ n: 1, complexity: 'LOW' });
    const second = recordsFor({ n: 2, complexity: 'MEDIUM_HIGH' });
    await s.save(first);
    await s.save(second);
    expect((await load(s)(first.attention.attentionId))?.events[0]).toMatchObject({
      complexity: 'LOW',
    });
    expect((await load(s)(second.attention.attentionId))?.events[0]).toMatchObject({
      complexity: 'MEDIUM_HIGH',
    });
  });
});

describe('loadHeaderFacts · confirmed measurements (HU-03)', () => {
  const READY = (): MotorState => ({ status: 'ready', motor: PORT });
  const FIRST = completeDraft({ bleedingMl: 600, systolic: 100, heartRate: 110 });
  const SECOND = completeDraft({ bleedingMl: 1200, systolic: 90, diastolic: 60, heartRate: 120 });

  const seeded = async () => {
    const s = setupAttentionStore();
    await s.save(recordsFor({ n: 1 }));
    return s;
  };

  it('adds each measurement as a confirmed event with the IC of the engine and the volume', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 2_000_000, FIRST);
    await addMeasurement(s, 1, 2, 3_000_000, SECOND);
    const facts = await load(s, READY)(recordsFor({ n: 1 }).attention.attentionId);
    expect(facts?.events).toHaveLength(3);
    expect(facts?.events[1]).toMatchObject({
      class: 'HPP_MEDICION',
      confirmed: true,
      ic: 1.1,
      volumeMl: 600,
    });
    expect(facts?.events[2]).toMatchObject({ confirmed: true, ic: 1.33, volumeMl: 1200 });
  });

  it('shows in the header the IC and the volume of the last measurement', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 2_000_000, FIRST);
    await addMeasurement(s, 1, 2, 3_000_000, SECOND);
    expect(await headerOf(s, 1, READY)).toMatchObject({ ic: '1,33', volumeMl: 1200 });
  });

  it('uses the last one by time, not the last one that was saved', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 3_000_000, SECOND);
    await addMeasurement(s, 1, 2, 2_000_000, FIRST);
    expect(await headerOf(s, 1, READY)).toMatchObject({ ic: '1,33', volumeMl: 1200 });
  });

  it('keeps the volume and leaves the IC empty without rules, without failing (CA-E08.7)', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 2_000_000, FIRST);
    expect(await headerOf(s, 1)).toMatchObject({ ic: null, volumeMl: 600 });
  });

  it('leaves the IC empty when reading the engine throws', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 2_000_000, FIRST);
    const broken = (): MotorState => {
      throw new Error('reglas ilegibles');
    };
    expect(await headerOf(s, 1, broken)).toMatchObject({ ic: null, volumeMl: 600 });
  });

  it('leaves the IC empty when the engine fails computing it', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 2_000_000, FIRST);
    const motor = {
      ...PORT,
      shockIndex: () => {
        throw new Error('falla del motor');
      },
    };
    expect(await headerOf(s, 1, () => ({ status: 'ready', motor }))).toMatchObject({
      ic: null,
      volumeMl: 600,
    });
  });

  it('does not ask for the engine when there is nothing to compute', async () => {
    const s = await seeded();
    const calls = { total: 0 };
    await load(s, () => {
      calls.total += 1;
      return READY();
    })(recordsFor({ n: 1 }).attention.attentionId);
    expect(calls.total).toBe(0);
  });

  it('does not mix the measurements of two attentions', async () => {
    const s = await seeded();
    await s.save(recordsFor({ n: 2 }));
    await addMeasurement(s, 1, 1, 2_000_000, FIRST);
    await addMeasurement(s, 2, 1, 2_500_000, SECOND);
    expect(await headerOf(s, 1, READY)).toMatchObject({ volumeMl: 600 });
    expect(await headerOf(s, 2, READY)).toMatchObject({ volumeMl: 1200 });
  });
});

describe('loadHeaderFacts · stage of the hemorrhage (HU-07, D7-13)', () => {
  const READY = (): MotorState => ({ status: 'ready', motor: PORT });
  // 600 mL con IC 1,10 confirman por A y dan estadio II (el IC manda sobre el volumen).
  const STAGE_II = completeDraft({ bleedingMl: 600, systolic: 100, diastolic: 60, heartRate: 110 });
  const STAGE_III = completeDraft({
    bleedingMl: 600,
    systolic: 100,
    diastolic: 60,
    heartRate: 150,
  });
  const NOT_MET = completeDraft({
    bleedingMl: 100,
    systolic: 110,
    diastolic: 70,
    heartRate: 80,
    abnormalUterineTone: false,
  });

  const seeded = async () => {
    const s = setupAttentionStore();
    await s.save(recordsFor({ n: 1 }));
    return s;
  };

  const stageOf = async (s: Store, motor: () => MotorState = READY) =>
    (await load(s, motor)(recordsFor({ n: 1 }).attention.attentionId))?.stage;

  it('is null with no measurements, and does not ask for the engine', async () => {
    const s = await seeded();
    const calls = { total: 0 };
    const stage = await stageOf(s, () => {
      calls.total += 1;
      return READY();
    });
    expect(stage).toBeNull();
    expect(calls.total).toBe(0);
  });

  it('gives the stage of the saved measurements and shows it in the header', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 2_000_000, STAGE_II);
    expect(await stageOf(s)).toBe(2);
    expect((await headerOf(s, 1, READY)).stage).toBe(2);
  });

  it('keeps the stage when a later measurement is milder, and raises it when it is worse', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 2_000_000, STAGE_II);
    await addMeasurement(s, 1, 2, 3_000_000, NOT_MET);
    expect(await stageOf(s)).toBe(2);
    await addMeasurement(s, 1, 3, 4_000_000, STAGE_III);
    expect(await stageOf(s)).toBe(3);
  });

  it('does not depend on the order the measurements were saved in', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 3_000_000, STAGE_III);
    await addMeasurement(s, 1, 2, 2_000_000, STAGE_II);
    expect(await stageOf(s)).toBe(3);
  });

  it('is null while the hemorrhage is not confirmed', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 2_000_000, NOT_MET);
    expect(await stageOf(s)).toBeNull();
  });

  it('is null without valid rules, and the header still opens (CA-E08.7)', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 2_000_000, STAGE_II);
    expect(await stageOf(s, () => NO_RULES)).toBeNull();
    expect((await headerOf(s, 1)).stage).toBeNull();
  });

  it('is null when reading the engine throws', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 2_000_000, STAGE_II);
    const broken = (): MotorState => {
      throw new Error('reglas ilegibles');
    };
    expect(await stageOf(s, broken)).toBeNull();
  });

  it('is null when the engine fails replaying the measurements', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 2_000_000, STAGE_II);
    const motor = {
      ...PORT,
      evaluate: () => {
        throw new Error('falla del motor');
      },
    };
    expect(await stageOf(s, () => ({ status: 'ready', motor }))).toBeNull();
  });

  it('does not mix the stage of two attentions', async () => {
    const s = await seeded();
    await s.save(recordsFor({ n: 2 }));
    await addMeasurement(s, 1, 1, 2_000_000, STAGE_II);
    await addMeasurement(s, 2, 1, 2_500_000, STAGE_III);
    expect(await stageOf(s)).toBe(2);
    const second = await load(s, READY)(recordsFor({ n: 2 }).attention.attentionId);
    expect(second?.stage).toBe(3);
  });

  it('writes nothing', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 2_000_000, STAGE_II);
    const attentionId = recordsFor({ n: 1 }).attention.attentionId;
    const before = JSON.stringify(await s.repository.find(await s.reader(), attentionId));
    await stageOf(s);
    expect(JSON.stringify(await s.repository.find(await s.reader(), attentionId))).toBe(before);
  });
});

describe('loadHeaderFacts · confirmation derived by the rules (HU-06)', () => {
  const READY = (): MotorState => ({ status: 'ready', motor: PORT });
  const MET = completeDraft({ bleedingMl: 600, systolic: 100, diastolic: 60, heartRate: 110 });
  const NOT_MET = completeDraft({
    bleedingMl: 100,
    systolic: 110,
    diastolic: 70,
    heartRate: 80,
    abnormalUterineTone: false,
  });

  const seeded = async () => {
    const s = setupAttentionStore();
    await s.save(recordsFor({ n: 1 }));
    return s;
  };

  const confirmedOf = async (s: Store, motor: () => MotorState = READY) =>
    (await load(s, motor)(recordsFor({ n: 1 }).attention.attentionId))?.confirmed;

  it('is false with no measurements, and does not ask for the engine', async () => {
    const s = await seeded();
    const calls = { total: 0 };
    const confirmed = await confirmedOf(s, () => {
      calls.total += 1;
      return READY();
    });
    expect(confirmed).toBe(false);
    expect(calls.total).toBe(0);
  });

  it('is true once a saved measurement meets the definition', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 2_000_000, MET);
    expect(await confirmedOf(s)).toBe(true);
  });

  it('stays true when a later measurement does not meet it (N-12)', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 2_000_000, MET);
    await addMeasurement(s, 1, 2, 3_000_000, NOT_MET);
    expect(await confirmedOf(s)).toBe(true);
  });

  it('is false while no measurement meets the definition', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 2_000_000, NOT_MET);
    expect(await confirmedOf(s)).toBe(false);
  });

  it('is false without valid rules, and the header still opens (CA-E08.7)', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 2_000_000, MET);
    expect(await confirmedOf(s, () => NO_RULES)).toBe(false);
  });

  it('is false when reading the engine throws', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 2_000_000, MET);
    const broken = (): MotorState => {
      throw new Error('reglas ilegibles');
    };
    expect(await confirmedOf(s, broken)).toBe(false);
  });
});

describe('loadHeaderFacts · massive hemorrhage derived by the rules (HU-10)', () => {
  const READY = (): MotorState => ({ status: 'ready', motor: PORT });
  const base = { systolic: 100, diastolic: 60, heartRate: 110 };
  const MASSIVE = completeDraft({ ...base, bleedingMl: 2100 });
  const MILD = completeDraft({ ...base, bleedingMl: 700 });

  const seeded = async () => {
    const s = setupAttentionStore();
    await s.save(recordsFor({ n: 1 }));
    return s;
  };

  const massiveOf = async (s: Store, motor: () => MotorState = READY) =>
    (await load(s, motor)(recordsFor({ n: 1 }).attention.attentionId))?.massive;

  it('is false with no measurements, and does not ask for the engine', async () => {
    const s = await seeded();
    const calls = { total: 0 };
    const massive = await massiveOf(s, () => {
      calls.total += 1;
      return READY();
    });
    expect(massive).toBe(false);
    expect(calls.total).toBe(0);
  });

  it('is true once a saved measurement is over 2,000 mL', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 2_000_000, MASSIVE);
    expect(await massiveOf(s)).toBe(true);
  });

  it('is false with a measurement that does not reach the criteria', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 2_000_000, MILD);
    expect(await massiveOf(s)).toBe(false);
  });

  it('stays true when a later measurement is milder (R-MA-01, CA-10.4)', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 2_000_000, MASSIVE);
    await addMeasurement(s, 1, 2, 3_000_000, MILD);
    expect(await massiveOf(s)).toBe(true);
  });

  it('is false without valid rules, and the header still opens (CA-E08.7)', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 2_000_000, MASSIVE);
    expect(await massiveOf(s, () => NO_RULES)).toBe(false);
  });
});

describe('loadHeaderFacts · stopwatch and milestones (HU-12, N-06)', () => {
  const READY = (): MotorState => ({ status: 'ready', motor: PORT });
  // 600 mL: confirma por el criterio A (la medición por omisión de las pruebas).
  const MET = completeDraft();
  const CALM_DRAFT = completeDraft({
    bleedingMl: 100,
    systolic: 120,
    diastolic: 80,
    heartRate: 70,
  });

  const seeded = async () => {
    const s = setupAttentionStore();
    await s.save(recordsFor({ n: 1 }));
    return s;
  };
  const factsOf = async (s: Store, motor: () => MotorState = READY) =>
    load(s, motor)(recordsFor({ n: 1 }).attention.attentionId);

  it('has no confirmation instant and no milestones with no measurements', async () => {
    const facts = await factsOf(await seeded());
    expect(facts).toMatchObject({ confirmedAt: null, milestones: [] });
  });

  it('starts the stopwatch at the measurement that confirmed the HPP', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 2_000_000, MET);
    expect((await factsOf(s))?.confirmedAt).toBe(2_000_000);
  });

  it('keeps the first confirmation: a later measurement or stage does not restart it (CA-12.2)', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 2_000_000, MET);
    await addMeasurement(s, 1, 2, 3_000_000, completeDraft({ bleedingMl: 1500 }));
    await addMeasurement(s, 1, 3, 4_000_000, CALM_DRAFT);
    expect((await factsOf(s))?.confirmedAt).toBe(2_000_000);
  });

  it('is the same whatever order the measurements were saved in', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 2, 3_000_000, completeDraft({ bleedingMl: 1500 }));
    await addMeasurement(s, 1, 1, 2_000_000, MET);
    expect((await factsOf(s))?.confirmedAt).toBe(2_000_000);
  });

  it('has no instant while the HPP is not confirmed, and no milestones either', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 2_000_000, CALM_DRAFT);
    expect(await factsOf(s)).toMatchObject({ confirmed: false, confirmedAt: null, milestones: [] });
  });

  it('gives the milestones of the rules with their interventions', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 2_000_000, MET);
    expect((await factsOf(s))?.milestones).toEqual([
      { minute: 5, label: 'diagnóstico' },
      { minute: 10, label: 'manejo con medicamentos' },
      { minute: 15, label: 'traje antichoque no neumático' },
      { minute: 20, label: 'balón' },
      { minute: 30, label: 'decisión de cirugía' },
    ]);
  });

  it('gives no clock and no milestones when the rules are not available, and does not fail (CA-E08.7)', async () => {
    const s = await seeded();
    await addMeasurement(s, 1, 1, 2_000_000, MET);
    expect(await factsOf(s, () => ({ status: 'unavailable', problems: [] }))).toMatchObject({
      confirmedAt: null,
      milestones: [],
    });
  });
});
