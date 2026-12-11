/**
 * Tests for the stage of P-06 through the clinical flow service (HU-07): `loadSeverity` only reads
 * and calculates, from the measurements saved on the device and the rules of the engine (CA-07.x,
 * CA-E08.x). The stage is never stored: nothing is written when it is read.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import type { EvaluationInput } from '../../../../src/features/atencion/application/clinical-flow-service';
import type { CompleteDraft } from '../../../../src/features/atencion/domain';
import {
  OPENED,
  READY,
  setup,
  UNAVAILABLE,
  USER,
  type Setup,
} from '../../../support/clinical-flow-setup';
import { CALM } from '../../../support/diagnosis-fixtures';
import { completeDraft } from '../../../support/measurement-fixtures';

const draft = (overrides: Partial<CompleteDraft> = {}): CompleteDraft =>
  completeDraft({ ...CALM, ...overrides });

// 1 200 mL con IC 0,80: estadio II por volumen.
const STAGE_II = (): CompleteDraft =>
  draft({ bleedingMl: 1200, systolic: 100, diastolic: 60, heartRate: 80 });

// 600 mL con IC 1,50: estadio III por IC.
const STAGE_III = (): CompleteDraft =>
  draft({ bleedingMl: 600, systolic: 100, diastolic: 60, heartRate: 150 });

const evaluate = (attentionId: string, value: CompleteDraft): EvaluationInput => ({
  attentionId,
  userId: USER,
  draft: value,
  confirmations: {},
});

const measure = async (s: Setup, attentionId: string, value: CompleteDraft) => {
  const result = await s.flow.confirm(evaluate(attentionId, value));
  s.advance();
  return result;
};

const footprint = async (s: Setup, attentionId: string): Promise<string> =>
  JSON.stringify({
    attention: await s.repository.find(await s.services.reader(), attentionId),
    states: await s.repository.stateChangesOf(await s.services.reader(), attentionId),
    measurements: (await s.repository.measurementsOf(await s.services.reader(), attentionId))
      .length,
    outbox: await s.count('outbox'),
    events: await s.count('clinical_event'),
  });

describe('loadSeverity', () => {
  it('is undetermined and open while nothing was measured, without needing the rules', async () => {
    const s = setup({ motor: () => UNAVAILABLE });
    const attentionId = await s.startWithPatient();
    expect(await s.flow.loadSeverity(attentionId, USER)).toEqual({
      ok: true,
      view: { severity: null, open: true, level: 'LOW', weightMissing: false },
    });
  });

  it('asks for the weight only at Estadio III without it (HUHPP_006, escenario 3)', async () => {
    const s = setup();
    const noWeight = await s.startWithPatient('LOW', null);
    await measure(s, noWeight, STAGE_III());
    expect(await s.flow.loadSeverity(noWeight, USER)).toMatchObject({
      ok: true,
      view: { severity: { stage: 3 }, weightMissing: true },
    });
    const withWeight = await s.startWithPatient('LOW');
    await measure(s, withWeight, STAGE_III());
    expect(await s.flow.loadSeverity(withWeight, USER)).toMatchObject({
      ok: true,
      view: { severity: { stage: 3 }, weightMissing: false },
    });
    const stageTwo = await s.startWithPatient('LOW', null);
    await measure(s, stageTwo, STAGE_II());
    expect(await s.flow.loadSeverity(stageTwo, USER)).toMatchObject({
      ok: true,
      view: { severity: { stage: 2 }, weightMissing: false },
    });
  });

  it('gives the level of the attention, which decides the consultation aids (HU-08)', async () => {
    const s = setup({ motor: () => UNAVAILABLE });
    const medium = await s.startWithPatient('MEDIUM_HIGH');
    expect(await s.flow.loadSeverity(medium, USER)).toMatchObject({
      ok: true,
      view: { level: 'MEDIUM_HIGH' },
    });
    const low = await s.startWithPatient('LOW');
    expect(await s.flow.loadSeverity(low, USER)).toMatchObject({
      ok: true,
      view: { level: 'LOW' },
    });
  });

  it('gives the stage with the measurement that assigned it and the notice of the engine', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    const result = await s.flow.loadSeverity(attentionId, USER);
    expect(result).toMatchObject({
      ok: true,
      view: {
        open: true,
        severity: {
          stage: 2,
          stageByIc: 1,
          stageByVolume: 2,
          assignedBy: { number: 1, at: OPENED + 60_000, bleedingMl: 1200 },
        },
      },
    });
    const notices = result.ok ? result.view.severity?.notices : [];
    expect(notices).toEqual([
      { id: 'MSG-11', text: 'Estadio II. Inicie manejo inmediato.', critical: true },
    ]);
  });

  it('raises the stage with a worse measurement and lowers it with a milder one (V-52)', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    await measure(s, attentionId, draft());
    expect(await s.flow.loadSeverity(attentionId, USER)).toMatchObject({
      ok: true,
      view: { severity: { stage: 1, assignedBy: { number: 2 } } },
    });
    await measure(s, attentionId, STAGE_III());
    expect(await s.flow.loadSeverity(attentionId, USER)).toMatchObject({
      ok: true,
      view: { severity: { stage: 3, assignedBy: { number: 3 } } },
    });
  });

  it('is undetermined while no measurement confirms the hemorrhage', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, draft());
    expect(await s.flow.loadSeverity(attentionId, USER)).toEqual({
      ok: true,
      view: { severity: null, open: true, level: 'LOW', weightMissing: false },
    });
  });

  it('writes nothing', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    const before = await footprint(s, attentionId);
    await s.flow.loadSeverity(attentionId, USER);
    expect(await footprint(s, attentionId)).toBe(before);
  });

  it('is ATENCION_NO_ENCONTRADA for an attention that is not on this device', async () => {
    const s = setup();
    expect(await s.flow.loadSeverity('00000000-0000-4000-8000-0000000000ff', USER)).toEqual({
      ok: false,
      error: 'ATENCION_NO_ENCONTRADA',
    });
  });

  it('treats the attention of another user of the device as not found', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    expect(await s.flow.loadSeverity(attentionId, 'user-2')).toEqual({
      ok: false,
      error: 'ATENCION_NO_ENCONTRADA',
    });
  });

  it('is REGLAS_NO_DISPONIBLES when there are measurements and no valid rules', async () => {
    const control = { available: true };
    const s = setup({ motor: () => (control.available ? READY : UNAVAILABLE) });
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    control.available = false;
    expect(await s.flow.loadSeverity(attentionId, USER)).toEqual({
      ok: false,
      error: 'REGLAS_NO_DISPONIBLES',
    });
  });
});
