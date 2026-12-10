/**
 * Tests for the diagnosis of P-05 and the closing of the attention through the clinical flow service
 * (HU-04): `loadDiagnosis` only reads and calculates; `closeAttention` closes only when the rules
 * engine gives «No cumple» and saves the closing with its pending operation in ONE transaction
 * (CA-04.x, V-34, R-DX-06, CA-E08.x). The engine, not the app, decides who may close.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import type { EvaluationInput } from '../../../../src/features/atencion/application/clinical-flow-service';
import {
  CLOSED_STEP,
  NOT_MET_CLOSE_REASON,
  type CompleteDraft,
} from '../../../../src/features/atencion/domain';
import type { buildAttentionBody } from '../../../../src/features/offline/domain/canonical-body';
import {
  OPENED,
  READY,
  setup,
  UNAVAILABLE,
  USER,
  type Setup,
} from '../../../support/clinical-flow-setup';
import { CALM } from '../../../support/diagnosis-fixtures';
import {
  calmDraftArbitrary,
  thresholdDraftArbitrary,
} from '../../../support/measurement-arbitraries';
import { completeDraft } from '../../../support/measurement-fixtures';

const RUNS = Number(process.env.FC_RUNS ?? 100);

// Sin ningún criterio: 100 mL con signos normales (diagnóstico «No cumple»).
const calm = (overrides: Partial<CompleteDraft> = {}): CompleteDraft =>
  completeDraft({ ...CALM, ...overrides });

// 550 mL: criterio A (diagnóstico confirmado).
const confirming = (): CompleteDraft => calm({ bleedingMl: 550 });

const evaluate = (attentionId: string, draft: CompleteDraft): EvaluationInput => ({
  attentionId,
  userId: USER,
  draft,
  confirmations: {},
});

const measure = async (s: Setup, attentionId: string, draft: CompleteDraft) => {
  const result = await s.flow.confirm(evaluate(attentionId, draft));
  s.advance();
  return result;
};

const attentionOf = async (s: Setup, attentionId: string) =>
  s.repository.find(await s.services.reader(), attentionId);

const stateChangesOf = async (s: Setup, attentionId: string) =>
  s.repository.stateChangesOf(await s.services.reader(), attentionId);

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

// Todo lo que cambiaría si el cierre se guardara a medias.
const footprint = async (s: Setup, attentionId: string): Promise<string> =>
  JSON.stringify({
    attention: await attentionOf(s, attentionId),
    states: await stateChangesOf(s, attentionId),
    measurements: (await measurementsOf(s, attentionId)).length,
    outbox: (await outbox(s)).map(({ operation, status, payload_revision, payload }) => ({
      operation,
      status,
      payload_revision,
      payload,
    })),
    events: await s.count('clinical_event'),
  });

describe('loadDiagnosis', () => {
  it('is undetermined and open while nothing was measured, without needing the rules', async () => {
    const s = setup({ motor: () => UNAVAILABLE });
    const attentionId = await s.startWithPatient();
    expect(await s.flow.loadDiagnosis(attentionId, USER)).toEqual({
      ok: true,
      view: { diagnosis: null, open: true },
    });
  });

  it('gives the confirmed diagnosis with its criterion, time and notices of the engine', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, confirming());
    const result = await s.flow.loadDiagnosis(attentionId, USER);
    expect(result).toMatchObject({
      ok: true,
      view: {
        open: true,
        diagnosis: {
          result: 'CONFIRMED',
          criterion: 'A',
          confirmedAt: OPENED + 60_000,
          confirmedOffsetMin: -300,
        },
      },
    });
    const notices = result.ok ? result.view.diagnosis?.notices.map((item) => item.id) : [];
    expect(notices).toEqual(['MSG-08', 'MSG-34']);
  });

  it('gives «No cumple» when no measurement confirms', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, calm());
    expect(await s.flow.loadDiagnosis(attentionId, USER)).toMatchObject({
      ok: true,
      view: { open: true, diagnosis: { result: 'NOT_MET', criterion: null } },
    });
  });

  it('writes nothing', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, confirming());
    const before = await footprint(s, attentionId);
    await s.flow.loadDiagnosis(attentionId, USER);
    expect(await footprint(s, attentionId)).toBe(before);
  });

  it('keeps showing the result of a closed attention, as read-only', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, calm());
    await s.flow.closeAttention({ attentionId, userId: USER });
    expect(await s.flow.loadDiagnosis(attentionId, USER)).toMatchObject({
      ok: true,
      view: { open: false, diagnosis: { result: 'NOT_MET' } },
    });
  });

  it('is ATENCION_NO_ENCONTRADA for an attention that is not on this device', async () => {
    const s = setup();
    expect(await s.flow.loadDiagnosis('00000000-0000-4000-8000-0000000000ff', USER)).toEqual({
      ok: false,
      error: 'ATENCION_NO_ENCONTRADA',
    });
  });

  it('treats the attention of another user of the device as not found', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, confirming());
    expect(await s.flow.loadDiagnosis(attentionId, 'user-2')).toEqual({
      ok: false,
      error: 'ATENCION_NO_ENCONTRADA',
    });
  });

  it('is REGLAS_NO_DISPONIBLES when there are measurements and no valid rules', async () => {
    const control = { available: true };
    const s = setup({ motor: () => (control.available ? READY : UNAVAILABLE) });
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, confirming());
    control.available = false;
    expect(await s.flow.loadDiagnosis(attentionId, USER)).toEqual({
      ok: false,
      error: 'REGLAS_NO_DISPONIBLES',
    });
  });
});

describe('closeAttention · what it saves (CA-04.x, V-34)', () => {
  it('closes the attention in the final step and saves the closing as one more state', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, calm());
    const before = (await attentionOf(s, attentionId))!;
    const result = await s.flow.closeAttention({ attentionId, userId: USER });
    expect(result).toEqual({ ok: true });
    expect(await attentionOf(s, attentionId)).toEqual({
      ...before,
      visitState: 'CLOSED',
      closedAt: s.clockState.now,
      closedOffsetMin: -300,
      currentStep: CLOSED_STEP,
      localRevision: before.localRevision + 1,
    });
    const states = await stateChangesOf(s, attentionId);
    expect(states.map((item) => [item.ord, item.state])).toEqual([
      [1, 'OPEN'],
      [2, 'CLOSED'],
    ]);
    expect(states[1]).toMatchObject({
      reason: NOT_MET_CLOSE_REASON,
      continuesAttention: false,
      userId: USER,
      occurredAt: s.clockState.now,
    });
  });

  it('keeps every measurement and adds no event', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, calm());
    await measure(s, attentionId, calm({ bleedingMl: 200 }));
    const measurements = await measurementsOf(s, attentionId);
    const events = await s.count('clinical_event');
    await s.flow.closeAttention({ attentionId, userId: USER });
    expect(await measurementsOf(s, attentionId)).toEqual(measurements);
    expect(await s.count('clinical_event')).toBe(events);
  });

  it('queues the closed attention with its CERRADA state, closing time and final step', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, calm());
    await s.flow.closeAttention({ attentionId, userId: USER });
    const queued = await outbox(s);
    expect(queued).toHaveLength(1);
    const { atencion } = queued[0]!.body;
    expect(atencion.pasoActual).toBe(CLOSED_STEP);
    expect(atencion.cerradoEn).toBe('2026-12-03T22:17:00.000-05:00');
    expect(atencion.estados.map((item) => item.estado)).toEqual(['ABIERTA', 'CERRADA']);
    expect(atencion.estados[1]).toMatchObject({
      orden: 2,
      motivo: NOT_MET_CLOSE_REASON,
      continuaAtencion: false,
    });
  });

  it('carries the revision that is saved, so what travels is what is stored', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, calm());
    await s.flow.closeAttention({ attentionId, userId: USER });
    const saved = (await attentionOf(s, attentionId))!;
    expect((await outbox(s))[0]!.payload_revision).toBe(saved.localRevision);
  });

  it('asks for the sync pass once, after the commit', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, calm());
    const calls: string[] = [];
    await s.flow.closeAttention({ attentionId, userId: USER }, () => {
      calls.push('sync');
    });
    expect(calls).toEqual(['sync']);
  });

  it('keeps the closing if the request for the sync pass fails', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, calm());
    const result = await s.flow.closeAttention({ attentionId, userId: USER }, () => {
      throw new Error('sin cola');
    });
    expect(result).toEqual({ ok: true });
    expect((await attentionOf(s, attentionId))?.visitState).toBe('CLOSED');
  });

  it('never closes before the attention was opened, even with a clock that went back', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, calm());
    s.clockState.now = OPENED - 3_600_000;
    await s.flow.closeAttention({ attentionId, userId: USER });
    expect((await attentionOf(s, attentionId))?.closedAt).toBe(OPENED);
  });
});

describe('closeAttention · one transaction', () => {
  it('leaves the attention open and every table as it was if queueing fails', async () => {
    const options = { recordFails: false };
    const s = setup(options);
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, calm());
    const before = await footprint(s, attentionId);
    options.recordFails = true;
    await expect(s.flow.closeAttention({ attentionId, userId: USER })).rejects.toBeDefined();
    expect(await footprint(s, attentionId)).toBe(before);
    expect((await attentionOf(s, attentionId))?.visitState).toBe('OPEN');
  });

  it('does not ask for the sync pass when nothing was saved', async () => {
    const options = { recordFails: false };
    const s = setup(options);
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, calm());
    options.recordFails = true;
    const calls: string[] = [];
    await s.flow
      .closeAttention({ attentionId, userId: USER }, () => {
        calls.push('sync');
      })
      .catch(() => undefined);
    expect(calls).toEqual([]);
  });
});

describe('closeAttention · what the engine does not allow (R-DX-06, V-34)', () => {
  it('is CIERRE_NO_PERMITIDO when the HPP is confirmed, and saves nothing', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, confirming());
    const before = await footprint(s, attentionId);
    expect(await s.flow.closeAttention({ attentionId, userId: USER })).toEqual({
      ok: false,
      error: 'CIERRE_NO_PERMITIDO',
    });
    expect(await footprint(s, attentionId)).toBe(before);
  });

  it('is CIERRE_NO_PERMITIDO when nothing was measured yet', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    expect(await s.flow.closeAttention({ attentionId, userId: USER })).toEqual({
      ok: false,
      error: 'CIERRE_NO_PERMITIDO',
    });
    expect((await attentionOf(s, attentionId))?.visitState).toBe('OPEN');
  });

  it('is CIERRE_NO_PERMITIDO after a later normal measurement: the confirmation stays', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, confirming());
    await measure(s, attentionId, calm());
    expect(await s.flow.closeAttention({ attentionId, userId: USER })).toMatchObject({
      ok: false,
      error: 'CIERRE_NO_PERMITIDO',
    });
  });

  it('closes after a re-evaluation that is still «No cumple», and not after one that confirms', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, calm());
    await measure(s, attentionId, calm({ bleedingMl: 250 }));
    expect(await s.flow.closeAttention({ attentionId, userId: USER })).toEqual({ ok: true });
    const other = await s.startWithPatient();
    await measure(s, other, calm());
    await measure(s, other, calm({ bleedingMl: 650 }));
    expect(await s.flow.closeAttention({ attentionId: other, userId: USER })).toMatchObject({
      ok: false,
      error: 'CIERRE_NO_PERMITIDO',
    });
  });

  it('is ATENCION_CERRADA when it was closed already, and adds nothing', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, calm());
    await s.flow.closeAttention({ attentionId, userId: USER });
    const before = await footprint(s, attentionId);
    expect(await s.flow.closeAttention({ attentionId, userId: USER })).toEqual({
      ok: false,
      error: 'ATENCION_CERRADA',
    });
    expect(await footprint(s, attentionId)).toBe(before);
  });

  it('is ATENCION_NO_ENCONTRADA for an unknown attention and for one of another user', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, calm());
    const before = await footprint(s, attentionId);
    const unknown = '00000000-0000-4000-8000-0000000000ff';
    expect(await s.flow.closeAttention({ attentionId: unknown, userId: USER })).toEqual({
      ok: false,
      error: 'ATENCION_NO_ENCONTRADA',
    });
    expect(await s.flow.closeAttention({ attentionId, userId: 'user-2' })).toEqual({
      ok: false,
      error: 'ATENCION_NO_ENCONTRADA',
    });
    expect(await footprint(s, attentionId)).toBe(before);
  });

  it('is REGLAS_NO_DISPONIBLES without a valid set of rules, and saves nothing', async () => {
    const control = { available: true };
    const s = setup({ motor: () => (control.available ? READY : UNAVAILABLE) });
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, calm());
    const before = await footprint(s, attentionId);
    control.available = false;
    expect(await s.flow.closeAttention({ attentionId, userId: USER })).toEqual({
      ok: false,
      error: 'REGLAS_NO_DISPONIBLES',
    });
    expect(await footprint(s, attentionId)).toBe(before);
  });
});

describe('a closed attention takes no more changes', () => {
  it('refuses a new evaluation with ATENCION_CERRADA and saves nothing', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, calm());
    await s.flow.closeAttention({ attentionId, userId: USER });
    const before = await footprint(s, attentionId);
    expect(await s.flow.confirm(evaluate(attentionId, confirming()))).toEqual({
      ok: false,
      error: 'ATENCION_CERRADA',
    });
    expect(await footprint(s, attentionId)).toBe(before);
  });

  it('is not listed among the open attentions any more', async () => {
    const s = setup();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, calm());
    const listed = async () =>
      (await s.repository.listOpen(await s.services.reader(), USER, 10)).map(
        (item) => item.attentionId,
      );
    expect(await listed()).toContain(attentionId);
    await s.flow.closeAttention({ attentionId, userId: USER });
    expect(await listed()).not.toContain(attentionId);
  });
});

describe('P40 · it closes only with «No cumple», and whole', () => {
  it('closes exactly when no saved measurement meets A or B; otherwise nothing changes', async () => {
    const anyDraft = fc.oneof(thresholdDraftArbitrary, calmDraftArbitrary, calmDraftArbitrary);
    await fc.assert(
      fc.asyncProperty(fc.array(anyDraft, { minLength: 0, maxLength: 3 }), async (drafts) => {
        const s = setup();
        const attentionId = await s.startWithPatient();
        const saved: CompleteDraft[] = [];
        for (const draft of drafts) {
          if ((await measure(s, attentionId, draft)).ok) {
            saved.push(draft);
          }
        }
        const confirms = (draft: CompleteDraft): boolean =>
          (draft.bleedingMl >= 500 && draft.bleedingTime === 'LESS_THAN_2H') ||
          (draft.bleedingMl >= 300 &&
            (draft.systolic < 100 ||
              draft.diastolic < 60 ||
              draft.heartRate > 100 ||
              200 * draft.heartRate >= 199 * draft.systolic ||
              draft.abnormalUterineTone === true));
        const mayClose = saved.length > 0 && !saved.some(confirms);
        const before = await footprint(s, attentionId);
        const result = await s.flow.closeAttention({ attentionId, userId: USER });
        if (!mayClose) {
          expect(result).toEqual({ ok: false, error: 'CIERRE_NO_PERMITIDO' });
          expect(await footprint(s, attentionId)).toBe(before);
          return;
        }
        expect(result).toEqual({ ok: true });
        const closed = (await attentionOf(s, attentionId))!;
        expect(closed.visitState).toBe('CLOSED');
        expect(closed.currentStep).toBe(CLOSED_STEP);
        expect((await stateChangesOf(s, attentionId)).map((item) => item.state)).toEqual([
          'OPEN',
          'CLOSED',
        ]);
        expect((await outbox(s))[0]!.payload_revision).toBe(closed.localRevision);
        // Una vez cerrada no admite más cambios y no queda nada a medias.
        const after = await footprint(s, attentionId);
        expect(await s.flow.closeAttention({ attentionId, userId: USER })).toMatchObject({
          error: 'ATENCION_CERRADA',
        });
        expect(await footprint(s, attentionId)).toBe(after);
      }),
      { numRuns: RUNS },
    );
  });
});
