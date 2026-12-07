/**
 * Tests for the steps A, B and C of the stage protocol (HU-14, P-08): what the screen shows (what is
 * done and when, the notices of the rules MSG-18 and MSG-17, whether the uterine massage is offered)
 * and the registration of «Hecho» and of the corrections. A registration is ONE immutable `ACTUACION`
 * event plus the new revision and the pending operation with the whole body, in ONE transaction
 * (CA-14.2, CA-14.15); it works with no network; a double tap saves once; a mistake is voided by a
 * NEW event, never erased (CA-14.13); a closed attention is read only; and nothing about the patient
 * travels (CA-14.16).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { MotorState } from '../../../../src/core/motor';
import { createClock } from '../../../../src/core/runtime/clock';
import type { ChangeRecorder } from '../../../../src/features/atencion/application/ports';
import {
  createTreatmentService,
  DOUBLE_TAP_WINDOW_MS,
  type AbcdeView,
  type TreatmentService,
} from '../../../../src/features/atencion/application/treatment-service';
import {
  MAX_TREATMENT_EVENTS,
  type CompleteDraft,
  type TreatmentItem,
} from '../../../../src/features/atencion/domain';
import { createUpdatePreparer } from '../../../../src/features/atencion/infrastructure/attention-change';
import type { buildAttentionBody } from '../../../../src/features/offline/domain/canonical-body';
import {
  hasher,
  OFFSET,
  READY,
  setup,
  UNAVAILABLE,
  USER,
  type Setup,
} from '../../../support/clinical-flow-setup';
import { completeDraft } from '../../../support/measurement-fixtures';

const OTHER_USER = 'user-2';
const MINUTE = 60_000;

// 600 mL: confirmada, estadio II (el masaje uterino se ofrece). 1800 mL: estadio III (no se ofrece).
const STAGE_II = (): CompleteDraft => completeDraft({ bleedingMl: 600 });
const STAGE_III = (): CompleteDraft => completeDraft({ bleedingMl: 1800 });

const treatmentIds = (): (() => string) => {
  let next = 0;
  return () => {
    next += 1;
    return `dddd${next.toString(16).padStart(4, '0')}-0000-4000-8000-000000000000`;
  };
};

type Built = { readonly s: Setup; readonly treatment: TreatmentService };

const build = (
  options: { readonly motor?: () => MotorState; readonly recordFails?: boolean } = {},
): Built => {
  const s = setup();
  const recordChange: ChangeRecorder = async (tx, change) => {
    if (options.recordFails) {
      throw new Error('falla al encolar');
    }
    return s.services.recordChange(tx, change);
  };
  const treatment = createTreatmentService({
    unitOfWork: s.services.unitOfWork,
    repository: s.repository,
    reader: s.services.reader,
    prepareUpdate: createUpdatePreparer(hasher),
    recordChange,
    ids: { uuid: treatmentIds() },
    clock: createClock(
      () => s.clockState.now,
      () => OFFSET,
    ),
    motor: options.motor ?? (() => READY),
  });
  return { s, treatment };
};

const measure = async (s: Setup, attentionId: string, draft: CompleteDraft) => {
  s.advance();
  const result = await s.flow.confirm({ attentionId, userId: USER, draft, confirmations: {} });
  if (!result.ok) {
    throw new Error('should confirm');
  }
};

const mark = (
  treatment: TreatmentService,
  attentionId: string,
  item: TreatmentItem,
  route?: 'SUBLINGUAL' | 'INTRARRECTAL',
) => treatment.mark({ attentionId, userId: USER, item, ...(route ? { route } : {}) });

const view = async (treatment: TreatmentService, attentionId: string): Promise<AbcdeView> => {
  const result = await treatment.load(attentionId, USER);
  if (!result.ok) {
    throw new Error(`should read: ${result.error}`);
  }
  return result.view;
};

const events = async (s: Setup, attentionId: string) =>
  s.repository.treatmentsOf(await s.services.reader(), attentionId);

const attentionOf = async (s: Setup, attentionId: string) =>
  s.repository.find(await s.services.reader(), attentionId);

const outbox = async (s: Setup) =>
  (
    await (
      await s.database()
    ).all<{ operation: string; payload_revision: number; payload: string }>(
      'SELECT operation, payload_revision, payload FROM outbox ORDER BY seq',
    )
  ).map((row) => ({
    ...row,
    body: JSON.parse(row.payload) as ReturnType<typeof buildAttentionBody>,
  }));

const itemOf = (v: AbcdeView, item: TreatmentItem) => v.items.find((entry) => entry.item === item)!;

describe('load (CA-14.1, CA-14.2)', () => {
  it('shows the ten items with nothing done, no notices and no rules needed, before any measurement', async () => {
    const { s, treatment } = build({ motor: () => UNAVAILABLE });
    const attentionId = await s.startWithPatient();
    const v = await view(treatment, attentionId);
    expect(v.open).toBe(true);
    expect(v.stage).toBeNull();
    // El nivel viene del inicio de la atención, aun sin mediciones ni reglas (texto de paraclínicos, V-39).
    expect(v.level).toBe('LOW');
    expect(v.items.map((entry) => entry.item)).toHaveLength(10);
    expect(v.items.every((entry) => entry.marks.length === 0)).toBe(true);
    expect(v.notices).toEqual([]);
    expect(v.watchReminder).toBe(false);
    // Sin mediciones no hay estadio: el masaje no se ofrece.
    expect(itemOf(v, 'UTERINE_MASSAGE').visible).toBe(false);
  });

  it('knows the stage of the rules and offers the uterine massage in stage II (R-VI-02)', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    const v = await view(treatment, attentionId);
    expect(v.stage).toBe(2);
    expect(itemOf(v, 'UTERINE_MASSAGE').visible).toBe(true);
    expect(itemOf(v, 'AIRWAY').visible).toBe(true);
  });

  it('does not offer the uterine massage in stage III', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_III());
    const v = await view(treatment, attentionId);
    expect(v.stage).toBe(3);
    expect(itemOf(v, 'UTERINE_MASSAGE').visible).toBe(false);
  });

  it('says the rules are not available when there are measurements and no rules', async () => {
    const rules = { ready: true };
    const { s, treatment } = build({ motor: () => (rules.ready ? READY : UNAVAILABLE) });
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    rules.ready = false;
    expect(await treatment.load(attentionId, USER)).toEqual({
      ok: false,
      error: 'REGLAS_NO_DISPONIBLES',
    });
  });

  it('is not found for an attention that is not on the device or belongs to someone else', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    expect(await treatment.load('a0000099-0000-4000-8000-000000000000', USER)).toEqual({
      ok: false,
      error: 'ATENCION_NO_ENCONTRADA',
    });
    expect(await treatment.load(attentionId, OTHER_USER)).toEqual({
      ok: false,
      error: 'ATENCION_NO_ENCONTRADA',
    });
  });
});

describe('mark a step (CA-14.2, CA-14.14, CA-14.15)', () => {
  it('writes ONE event with the hour of the device and the new revision, and moves the attention to P08', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    const before = (await attentionOf(s, attentionId))!;
    s.advance();
    const at = s.clockState.now;
    expect(await mark(treatment, attentionId, 'AIRWAY')).toEqual({ ok: true, saved: true });
    const saved = await events(s, attentionId);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      attentionId,
      occurredAt: at,
      offsetMin: OFFSET,
      userId: USER,
      item: 'AIRWAY',
      route: null,
      ordinal: null,
      correctsEventId: null,
    });
    const after = (await attentionOf(s, attentionId))!;
    expect(after.localRevision).toBe(before.localRevision + 1);
    expect(after.currentStep).toBe('P08');
    const v = await view(treatment, attentionId);
    expect(itemOf(v, 'AIRWAY').marks).toEqual([
      expect.objectContaining({ occurredAt: at, offsetMin: OFFSET, route: null, ordinal: null }),
    ]);
  });

  it('does a step only once: pressing it again changes nothing, even after the window', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    s.advance();
    await mark(treatment, attentionId, 'VENTILATION');
    const revision = (await attentionOf(s, attentionId))!.localRevision;
    s.advance(5 * MINUTE);
    expect(await mark(treatment, attentionId, 'VENTILATION')).toEqual({ ok: true, saved: false });
    expect(await events(s, attentionId)).toHaveLength(1);
    expect((await attentionOf(s, attentionId))!.localRevision).toBe(revision);
  });

  it('works before any measurement, with no rules for it', async () => {
    const { s, treatment } = build({ motor: () => UNAVAILABLE });
    const attentionId = await s.startWithPatient();
    s.advance();
    expect(await mark(treatment, attentionId, 'AIRWAY')).toEqual({ ok: true, saved: true });
  });

  it('asks for the sync pass once, after the commit, and a failure of that request undoes nothing', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    let calls = 0;
    s.advance();
    await treatment.mark({ attentionId, userId: USER, item: 'AIRWAY' }, () => {
      calls += 1;
    });
    expect(calls).toBe(1);
    expect(
      await treatment.mark({ attentionId, userId: USER, item: 'VENTILATION' }, () => {
        throw new Error('sin red');
      }),
    ).toEqual({ ok: true, saved: true });
    expect(await events(s, attentionId)).toHaveLength(2);
  });

  it('does not ask for the sync pass when nothing was saved', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    s.advance();
    await mark(treatment, attentionId, 'AIRWAY');
    let calls = 0;
    await treatment.mark({ attentionId, userId: USER, item: 'AIRWAY' }, () => {
      calls += 1;
    });
    expect(calls).toBe(0);
  });

  it('writes nothing when the pending operation cannot be queued (ONE transaction)', async () => {
    const { s, treatment } = build({ recordFails: true });
    const attentionId = await s.startWithPatient();
    const revision = (await attentionOf(s, attentionId))!.localRevision;
    s.advance();
    await expect(mark(treatment, attentionId, 'AIRWAY')).rejects.toThrow();
    expect(await events(s, attentionId)).toHaveLength(0);
    expect((await attentionOf(s, attentionId))!.localRevision).toBe(revision);
  });

  it('is not found for another user, and refuses a closed attention', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    expect(await treatment.mark({ attentionId, userId: OTHER_USER, item: 'AIRWAY' })).toEqual({
      ok: false,
      error: 'ATENCION_NO_ENCONTRADA',
    });
    await (
      await s.database()
    ).run(
      "UPDATE attention SET visit_state = 'CLOSED', closed_at = ?, closed_offset_min = ? WHERE attention_id = ?",
      [s.clockState.now + 1, OFFSET, attentionId],
    );
    expect(await mark(treatment, attentionId, 'AIRWAY')).toEqual({
      ok: false,
      error: 'ATENCION_CERRADA',
    });
    expect(await events(s, attentionId)).toHaveLength(0);
    // Una atención cerrada se puede consultar.
    const v = await view(treatment, attentionId);
    expect(v.open).toBe(false);
  });

  it('refuses a registration over the limit of an attention', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    const database = await s.database();
    for (let index = 0; index < MAX_TREATMENT_EVENTS; index += 1) {
      await database.run(
        `INSERT INTO treatment_event (event_id, attention_id, occurred_at, offset_min, user_id, item, ordinal)
         VALUES (?, ?, ?, ?, ?, 'OXYTOCIN', ?)`,
        [`seed-${index}`, attentionId, 1_000 + index, OFFSET, USER, index + 1],
      );
    }
    s.advance();
    expect(await mark(treatment, attentionId, 'AIRWAY')).toEqual({
      ok: false,
      error: 'LIMITE_DE_REGISTROS',
    });
    expect(await events(s, attentionId)).toHaveLength(MAX_TREATMENT_EVENTS);
  });
});

describe('medicines (CA-14.5, CA-14.6, CA-14.14)', () => {
  it('numbers each dose, and allows another dose once the double tap window has passed', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    s.advance();
    await mark(treatment, attentionId, 'OXYTOCIN');
    s.advance(DOUBLE_TAP_WINDOW_MS);
    expect(await mark(treatment, attentionId, 'OXYTOCIN')).toEqual({ ok: true, saved: true });
    expect((await events(s, attentionId)).map((event) => event.ordinal)).toEqual([1, 2]);
    const v = await view(treatment, attentionId);
    expect(itemOf(v, 'OXYTOCIN').marks.map((entry) => entry.ordinal)).toEqual([1, 2]);
  });

  it('takes a second press within the window as the same dose and saves nothing', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    s.advance();
    await mark(treatment, attentionId, 'OXYTOCIN');
    const revision = (await attentionOf(s, attentionId))!.localRevision;
    s.advance(DOUBLE_TAP_WINDOW_MS - 1);
    expect(await mark(treatment, attentionId, 'OXYTOCIN')).toEqual({ ok: true, saved: false });
    expect(await events(s, attentionId)).toHaveLength(1);
    expect((await attentionOf(s, attentionId))!.localRevision).toBe(revision);
  });

  it('asks for the route of the misoprostol, and refuses a route for anything else', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    s.advance();
    expect(await mark(treatment, attentionId, 'MISOPROSTOL')).toEqual({
      ok: false,
      error: 'VIA_REQUERIDA',
    });
    expect(await mark(treatment, attentionId, 'OXYTOCIN', 'SUBLINGUAL')).toEqual({
      ok: false,
      error: 'VIA_NO_APLICA',
    });
    expect(await events(s, attentionId)).toHaveLength(0);
  });

  it('keeps one double tap window per route of the misoprostol', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    s.advance();
    await mark(treatment, attentionId, 'MISOPROSTOL', 'SUBLINGUAL');
    s.advance(1_000);
    expect(await mark(treatment, attentionId, 'MISOPROSTOL', 'INTRARRECTAL')).toEqual({
      ok: true,
      saved: true,
    });
    expect(await mark(treatment, attentionId, 'MISOPROSTOL', 'SUBLINGUAL')).toEqual({
      ok: true,
      saved: false,
    });
    expect((await events(s, attentionId)).map((event) => [event.route, event.ordinal])).toEqual([
      ['SUBLINGUAL', 1],
      ['INTRARRECTAL', 2],
    ]);
  });
});

describe('the uterine massage (CA-14.8, R-VI-02)', () => {
  it('can be marked in stage II', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    s.advance();
    expect(await mark(treatment, attentionId, 'UTERINE_MASSAGE')).toEqual({
      ok: true,
      saved: true,
    });
  });

  it('is refused when the rules do not offer it (stage III)', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_III());
    s.advance();
    expect(await mark(treatment, attentionId, 'UTERINE_MASSAGE')).toEqual({
      ok: false,
      error: 'ELEMENTO_NO_DISPONIBLE',
    });
    expect(await events(s, attentionId)).toHaveLength(0);
  });
});

describe('the notices of the rules (CA-14.7, CA-14.9)', () => {
  it('shows MSG-18, the dose scheme, as soon as the methylergonovine is registered, with the text of the rules', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    expect((await view(treatment, attentionId)).notices).toEqual([]);
    s.advance();
    await mark(treatment, attentionId, 'METHYLERGONOVINE');
    const v = await view(treatment, attentionId);
    expect(v.notices.map((notice) => notice.id)).toEqual(['MSG-18']);
    expect(v.notices[0]!.text.length).toBeGreaterThan(0);
  });

  it('never blocks a sixth dose of methylergonovine: it is registered and MSG-18 stays on screen (CA-14.5, V-22)', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    for (let dose = 1; dose <= 6; dose += 1) {
      s.advance(DOUBLE_TAP_WINDOW_MS);
      expect(await mark(treatment, attentionId, 'METHYLERGONOVINE')).toEqual({
        ok: true,
        saved: true,
      });
    }
    const v = await view(treatment, attentionId);
    expect(itemOf(v, 'METHYLERGONOVINE').marks.map((entry) => entry.ordinal)).toEqual([
      1, 2, 3, 4, 5, 6,
    ]);
    expect(v.notices.map((notice) => notice.id)).toEqual(['MSG-18']);
  });

  it('reminds the second dose of tranexamic acid (MSG-17) only after the time of the rules', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    s.advance();
    await mark(treatment, attentionId, 'TRANEXAMIC_ACID');
    let v = await view(treatment, attentionId);
    expect(v.notices).toEqual([]);
    // Hay una dosis y falta el recordatorio: la pantalla sigue pendiente de él.
    expect(v.watchReminder).toBe(true);
    s.advance(31 * MINUTE);
    v = await view(treatment, attentionId);
    expect(v.notices.map((notice) => notice.id)).toEqual(['MSG-17']);
    expect(v.watchReminder).toBe(false);
  });

  it('stops reminding once the second dose of tranexamic acid is registered', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    s.advance();
    await mark(treatment, attentionId, 'TRANEXAMIC_ACID');
    s.advance(31 * MINUTE);
    expect(await mark(treatment, attentionId, 'TRANEXAMIC_ACID')).toEqual({
      ok: true,
      saved: true,
    });
    const v = await view(treatment, attentionId);
    expect(v.notices.map((notice) => notice.id)).not.toContain('MSG-17');
    expect(v.watchReminder).toBe(false);
  });
});

describe('voidMark (CA-14.13)', () => {
  it('voids a wrong registration with a NEW event that points at it, and never erases it', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    s.advance();
    await mark(treatment, attentionId, 'MISOPROSTOL', 'SUBLINGUAL');
    const [wrong] = await events(s, attentionId);
    s.advance(MINUTE);
    const at = s.clockState.now;
    const revision = (await attentionOf(s, attentionId))!.localRevision;
    expect(
      await treatment.voidMark({ attentionId, userId: USER, eventId: wrong!.eventId }),
    ).toEqual({ ok: true, saved: true });
    const saved = await events(s, attentionId);
    expect(saved).toHaveLength(2);
    expect(saved[0]).toEqual(wrong);
    expect(saved[1]).toMatchObject({
      correctsEventId: wrong!.eventId,
      item: 'MISOPROSTOL',
      route: 'SUBLINGUAL',
      ordinal: 1,
      occurredAt: at,
    });
    expect((await attentionOf(s, attentionId))!.localRevision).toBe(revision + 1);
    const v = await view(treatment, attentionId);
    expect(itemOf(v, 'MISOPROSTOL').marks).toEqual([]);
  });

  it('takes the next dose after a void as a new number, never repeated', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    s.advance();
    await mark(treatment, attentionId, 'OXYTOCIN');
    const [wrong] = await events(s, attentionId);
    s.advance(MINUTE);
    await treatment.voidMark({ attentionId, userId: USER, eventId: wrong!.eventId });
    s.advance(MINUTE);
    await mark(treatment, attentionId, 'OXYTOCIN');
    const active = (await view(treatment, attentionId)).items.find(
      (entry) => entry.item === 'OXYTOCIN',
    )!;
    expect(active.marks.map((entry) => entry.ordinal)).toEqual([2]);
  });

  it('takes a step as not done after a void, so it can be done again', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    s.advance();
    await mark(treatment, attentionId, 'AIRWAY');
    const [wrong] = await events(s, attentionId);
    s.advance(MINUTE);
    await treatment.voidMark({ attentionId, userId: USER, eventId: wrong!.eventId });
    s.advance(MINUTE);
    expect(await mark(treatment, attentionId, 'AIRWAY')).toEqual({ ok: true, saved: true });
    expect(itemOf(await view(treatment, attentionId), 'AIRWAY').marks).toHaveLength(1);
  });

  it('does nothing the second time (a double tap), and does not invent a record that never existed', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    s.advance();
    await mark(treatment, attentionId, 'AIRWAY');
    const [wrong] = await events(s, attentionId);
    s.advance(MINUTE);
    await treatment.voidMark({ attentionId, userId: USER, eventId: wrong!.eventId });
    expect(
      await treatment.voidMark({ attentionId, userId: USER, eventId: wrong!.eventId }),
    ).toEqual({ ok: true, saved: false });
    expect(await events(s, attentionId)).toHaveLength(2);
    expect(
      await treatment.voidMark({
        attentionId,
        userId: USER,
        eventId: 'e0000099-0000-4000-8000-000000000000',
      }),
    ).toEqual({ ok: false, error: 'REGISTRO_NO_ENCONTRADO' });
  });

  it('does not void a registration of another user or of a closed attention', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    s.advance();
    await mark(treatment, attentionId, 'AIRWAY');
    const [wrong] = await events(s, attentionId);
    expect(
      await treatment.voidMark({ attentionId, userId: OTHER_USER, eventId: wrong!.eventId }),
    ).toEqual({ ok: false, error: 'ATENCION_NO_ENCONTRADA' });
    await (
      await s.database()
    ).run(
      "UPDATE attention SET visit_state = 'CLOSED', closed_at = ?, closed_offset_min = ? WHERE attention_id = ?",
      [s.clockState.now + 1, OFFSET, attentionId],
    );
    expect(
      await treatment.voidMark({ attentionId, userId: USER, eventId: wrong!.eventId }),
    ).toEqual({ ok: false, error: 'ATENCION_CERRADA' });
  });
});

describe('the pending operation carries the steps (BR-SYNC-03, CA-14.15, CA-14.16)', () => {
  it('has each registration as an ACTUACION of the shared catalog with only the item, the route and the number', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    s.advance();
    await mark(treatment, attentionId, 'MISOPROSTOL', 'INTRARRECTAL');
    const rows = await outbox(s);
    const last = rows[rows.length - 1]!;
    const steps = last.body.atencion.eventos.filter((event) => event.clase === 'ACTUACION');
    expect(steps).toHaveLength(1);
    expect(steps[0]).toMatchObject({
      clase: 'ACTUACION',
      parametroVersionId: null,
      contenidoVersionId: null,
      corrigeEventoId: null,
      motivoCorreccion: null,
      actuacion: {
        dominio: 'HPP_AB_CDE',
        codigo: 'MISOPROSTOL',
        realizada: true,
        via: 'INTRARRECTAL',
        dosisOrdinal: 1,
      },
    });
    expect(Object.keys((steps[0] as { actuacion: object }).actuacion)).toEqual([
      'dominio',
      'codigo',
      'realizada',
      'via',
      'dosisOrdinal',
    ]);
    expect(last.payload_revision).toBe((await attentionOf(s, attentionId))!.localRevision);
    expect(last.body.atencion.pasoActual).toBe('P08');
  });

  it('sends a void as `realizada: false` that points at the wrong event with the fixed reason', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    s.advance();
    await mark(treatment, attentionId, 'OXYTOCIN');
    const [wrong] = await events(s, attentionId);
    s.advance(MINUTE);
    await treatment.voidMark({ attentionId, userId: USER, eventId: wrong!.eventId });
    const rows = await outbox(s);
    const steps = rows[rows.length - 1]!.body.atencion.eventos.filter(
      (event) => event.clase === 'ACTUACION',
    );
    expect(steps).toHaveLength(2);
    expect(steps[1]).toMatchObject({
      corrigeEventoId: wrong!.eventId,
      motivoCorreccion: 'ERROR_DE_REGISTRO',
      actuacion: { codigo: 'OXITOCINA', realizada: false, dosisOrdinal: 1 },
    });
  });

  it('keeps the steps in the body of every later change (a new measurement)', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    s.advance();
    await mark(treatment, attentionId, 'AIRWAY');
    await measure(s, attentionId, STAGE_III());
    const rows = await outbox(s);
    const last = rows[rows.length - 1]!;
    expect(last.body.atencion.eventos.filter((event) => event.clase === 'ACTUACION')).toHaveLength(
      1,
    );
  });

  it('works with no network: the sync pass is only asked, never awaited', async () => {
    const { s, treatment } = build();
    const attentionId = await s.startWithPatient();
    s.advance();
    const result = await treatment.mark(
      { attentionId, userId: USER, item: 'AIRWAY' },
      () => new Promise<never>(() => undefined) as unknown as void,
    );
    expect(result).toEqual({ ok: true, saved: true });
    expect((await outbox(s)).length).toBeGreaterThan(0);
  });
});
