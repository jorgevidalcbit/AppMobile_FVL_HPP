/**
 * Tests for the contact with the Hospital Padrino (HU-13): what the notice of P-05 and P-07 shows
 * (the notices of the rules, never copied) and the registration of «Hecho». A registration is ONE
 * immutable `CONTACTO` event plus the new revision and the pending operation with the whole body, in
 * ONE transaction (CA-13.5, CA-13.9); it works with no network; a double tap saves once; a closed
 * attention is read only; and nothing about the patient travels (CA-13.10). In medium or high
 * complexity the rules ask for no contact on P-07 (CA-13.8).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { MotorState } from '../../../../src/core/motor';
import { createClock } from '../../../../src/core/runtime/clock';
import {
  createContactService,
  DOUBLE_TAP_WINDOW_MS,
  type ContactService,
} from '../../../../src/features/atencion/application/contact-service';
import type { ChangeRecorder } from '../../../../src/features/atencion/application/ports';
import { MAX_CONTACT_EVENTS, type CompleteDraft } from '../../../../src/features/atencion/domain';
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
import { CALM } from '../../../support/diagnosis-fixtures';
import { completeDraft } from '../../../support/measurement-fixtures';

const OTHER_USER = 'user-2';

const calm = (overrides: Partial<CompleteDraft> = {}): CompleteDraft =>
  completeDraft({ ...CALM, ...overrides });

// 100 mL con signos normales: no cumple. 600 mL: confirmada, estadio II. 1800 mL: estadio III.
const NOT_MET = (): CompleteDraft => calm();
const STAGE_II = (): CompleteDraft => completeDraft({ bleedingMl: 600 });
const STAGE_III = (): CompleteDraft => completeDraft({ bleedingMl: 1800 });

const contactIds = (): (() => string) => {
  let next = 0;
  return () => {
    next += 1;
    return `cccc${next.toString(16).padStart(4, '0')}-0000-4000-8000-000000000000`;
  };
};

type Built = {
  readonly s: Setup;
  readonly contact: ContactService;
};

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
  const contact = createContactService({
    unitOfWork: s.services.unitOfWork,
    repository: s.repository,
    reader: s.services.reader,
    prepareUpdate: createUpdatePreparer(hasher),
    recordChange,
    ids: { uuid: contactIds() },
    clock: createClock(
      () => s.clockState.now,
      () => OFFSET,
    ),
    motor: options.motor ?? (() => READY),
  });
  return { s, contact };
};

const measure = async (s: Setup, attentionId: string, draft: CompleteDraft) => {
  s.advance();
  const result = await s.flow.confirm({ attentionId, userId: USER, draft, confirmations: {} });
  if (!result.ok) {
    throw new Error('should confirm');
  }
};

const register = (contact: ContactService, attentionId: string, screen: 'P-05' | 'P-07') =>
  contact.register({ attentionId, userId: USER, screen });

const events = async (s: Setup, attentionId: string) =>
  s.repository.contactsOf(await s.services.reader(), attentionId);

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

const noticeIds = async (
  contact: ContactService,
  attentionId: string,
  screen: 'P-05' | 'P-07',
): Promise<readonly string[]> => {
  const result = await contact.loadPrompt(attentionId, USER, screen);
  if (!result.ok) {
    throw new Error(`should read: ${result.error}`);
  }
  return result.prompt.notices.map((notice) => notice.id);
};

describe('loadPrompt · P-05 (CA-13.1)', () => {
  it('has nothing to ask before any measurement, and needs no rules for it', async () => {
    const { s, contact } = build({ motor: () => UNAVAILABLE });
    const attentionId = await s.startWithPatient();
    expect(await contact.loadPrompt(attentionId, USER, 'P-05')).toEqual({
      ok: true,
      prompt: { reason: 'HPP_CONFIRMATION', notices: [], contacts: [], settled: false, open: true },
    });
  });

  it.each(['LOW', 'MEDIUM_HIGH'] as const)(
    'asks for MSG-34 with the HPP confirmed, in %s complexity, with the text of the rules',
    async (level) => {
      const { s, contact } = build();
      const attentionId = await s.startWithPatient(level);
      await measure(s, attentionId, STAGE_II());
      const result = await contact.loadPrompt(attentionId, USER, 'P-05');
      expect(result).toMatchObject({
        ok: true,
        prompt: { reason: 'HPP_CONFIRMATION', contacts: [], settled: false, open: true },
      });
      expect(result.ok && result.prompt.notices).toEqual([
        { id: 'MSG-34', text: 'Comuníquese con el Hospital Padrino.', critical: true },
      ]);
    },
  );

  it('asks for nothing while the diagnosis is «No cumple»', async () => {
    const { s, contact } = build();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, NOT_MET());
    expect(await noticeIds(contact, attentionId, 'P-05')).toEqual([]);
  });

  it('says the rules are not available when there are measurements and no rules', async () => {
    const rules = { ready: true };
    const { s, contact } = build({ motor: () => (rules.ready ? READY : UNAVAILABLE) });
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    rules.ready = false;
    expect(await contact.loadPrompt(attentionId, USER, 'P-05')).toEqual({
      ok: false,
      error: 'REGLAS_NO_DISPONIBLES',
    });
  });

  it('is not found for an attention that is not on the device or belongs to someone else', async () => {
    const { s, contact } = build();
    const attentionId = await s.startWithPatient();
    expect(await contact.loadPrompt('a0000099-0000-4000-8000-000000000000', USER, 'P-05')).toEqual({
      ok: false,
      error: 'ATENCION_NO_ENCONTRADA',
    });
    expect(await contact.loadPrompt(attentionId, OTHER_USER, 'P-05')).toEqual({
      ok: false,
      error: 'ATENCION_NO_ENCONTRADA',
    });
  });
});

describe('loadPrompt · P-07 (CA-13.6, CA-13.7, CA-13.8)', () => {
  it('asks for MSG-16 in low complexity, stage II', async () => {
    const { s, contact } = build();
    const attentionId = await s.startWithPatient('LOW');
    await measure(s, attentionId, STAGE_II());
    const result = await contact.loadPrompt(attentionId, USER, 'P-07');
    expect(result.ok && result.prompt.reason).toBe('STAGE');
    expect(result.ok && result.prompt.notices).toEqual([
      {
        id: 'MSG-16',
        text: 'Tan pronto pueda establezca contacto con Hospital Padrino.',
        critical: expect.any(Boolean),
      },
    ]);
  });

  it('asks for the referral MSG-15 and MSG-16 in low complexity, stage III', async () => {
    const { s, contact } = build();
    const attentionId = await s.startWithPatient('LOW');
    await measure(s, attentionId, STAGE_III());
    expect(await noticeIds(contact, attentionId, 'P-07')).toEqual(['MSG-15', 'MSG-16']);
  });

  it.each([STAGE_II, STAGE_III])(
    'asks for no contact in medium or high complexity, whatever the stage (CA-13.8)',
    async (draft) => {
      const { s, contact } = build();
      const attentionId = await s.startWithPatient('MEDIUM_HIGH');
      await measure(s, attentionId, draft());
      expect(await noticeIds(contact, attentionId, 'P-07')).toEqual([]);
      // Solo el aviso al confirmar la HPP.
      expect(await noticeIds(contact, attentionId, 'P-05')).toEqual(['MSG-34']);
    },
  );
});

describe('register (CA-13.5, CA-13.9)', () => {
  it('writes ONE event with the reason of the screen, the hour of the device and the new revision', async () => {
    const { s, contact } = build();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    const before = (await attentionOf(s, attentionId))!;
    s.advance();
    const at = s.clockState.now;
    const result = await register(contact, attentionId, 'P-05');
    expect(result).toMatchObject({ ok: true, saved: true });
    const saved = await events(s, attentionId);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      attentionId,
      occurredAt: at,
      offsetMin: OFFSET,
      userId: USER,
      reason: 'HPP_CONFIRMATION',
    });
    const after = (await attentionOf(s, attentionId))!;
    expect(after.localRevision).toBe(before.localRevision + 1);
    // El contacto no mueve la atención de pantalla.
    expect(after.currentStep).toBe(before.currentStep);
  });

  it('saves the reason STAGE from P-07', async () => {
    const { s, contact } = build();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    await register(contact, attentionId, 'P-07');
    expect((await events(s, attentionId)).map((event) => event.reason)).toEqual(['STAGE']);
  });

  it('settles the notice: it shows the contacts of its reason and is no longer prominent', async () => {
    const { s, contact } = build();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    s.advance();
    await register(contact, attentionId, 'P-05');
    const result = await contact.loadPrompt(attentionId, USER, 'P-05');
    expect(result.ok && result.prompt.settled).toBe(true);
    expect(result.ok && result.prompt.contacts).toHaveLength(1);
    // El contacto de P-05 no atiende el aviso de P-07: son motivos distintos.
    const stage = await contact.loadPrompt(attentionId, USER, 'P-07');
    expect(stage.ok && stage.prompt.settled).toBe(false);
    expect(stage.ok && stage.prompt.contacts).toHaveLength(0);
  });

  it('takes a second press within the double tap window as the same contact and saves nothing', async () => {
    const { s, contact } = build();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    s.advance();
    await register(contact, attentionId, 'P-05');
    const revision = (await attentionOf(s, attentionId))!.localRevision;
    s.advance(DOUBLE_TAP_WINDOW_MS - 1);
    const again = await register(contact, attentionId, 'P-05');
    expect(again).toMatchObject({ ok: true, saved: false });
    expect(again.ok && again.contacts).toHaveLength(1);
    expect(await events(s, attentionId)).toHaveLength(1);
    expect((await attentionOf(s, attentionId))!.localRevision).toBe(revision);
  });

  it('allows more than one contact once the window has passed (CA-13.5)', async () => {
    const { s, contact } = build();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    s.advance();
    await register(contact, attentionId, 'P-05');
    s.advance(DOUBLE_TAP_WINDOW_MS);
    const second = await register(contact, attentionId, 'P-05');
    expect(second).toMatchObject({ ok: true, saved: true });
    expect(second.ok && second.contacts).toHaveLength(2);
    expect(await events(s, attentionId)).toHaveLength(2);
  });

  it('asks for the sync pass once, after the commit, and a failure of that request undoes nothing', async () => {
    const { s, contact } = build();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    let calls = 0;
    s.advance();
    await contact.register({ attentionId, userId: USER, screen: 'P-05' }, () => {
      calls += 1;
    });
    expect(calls).toBe(1);
    s.advance(DOUBLE_TAP_WINDOW_MS);
    expect(
      await contact.register({ attentionId, userId: USER, screen: 'P-05' }, () => {
        throw new Error('sin red');
      }),
    ).toMatchObject({ ok: true, saved: true });
    expect(await events(s, attentionId)).toHaveLength(2);
  });

  it('does not ask for the sync pass when nothing was saved', async () => {
    const { s, contact } = build();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    s.advance();
    await register(contact, attentionId, 'P-05');
    let calls = 0;
    await contact.register({ attentionId, userId: USER, screen: 'P-05' }, () => {
      calls += 1;
    });
    expect(calls).toBe(0);
  });

  it('is not found for another user or another device, and refuses a closed attention', async () => {
    const { s, contact } = build();
    const attentionId = await s.startWithPatient();
    expect(await contact.register({ attentionId, userId: OTHER_USER, screen: 'P-05' })).toEqual({
      ok: false,
      error: 'ATENCION_NO_ENCONTRADA',
    });
    await (
      await s.database()
    ).run(
      "UPDATE attention SET visit_state = 'CLOSED', closed_at = ?, closed_offset_min = ? WHERE attention_id = ?",
      [s.clockState.now + 1, OFFSET, attentionId],
    );
    expect(await register(contact, attentionId, 'P-05')).toEqual({
      ok: false,
      error: 'ATENCION_CERRADA',
    });
    expect(await events(s, attentionId)).toHaveLength(0);
  });

  it('refuses the contact over the limit of an attention', async () => {
    const { s, contact } = build();
    const attentionId = await s.startWithPatient();
    const database = await s.database();
    for (let index = 0; index < MAX_CONTACT_EVENTS; index += 1) {
      await database.run(
        `INSERT INTO contact_event (event_id, attention_id, occurred_at, offset_min, user_id, reason)
         VALUES (?, ?, ?, ?, ?, 'HPP_CONFIRMATION')`,
        [`seed-${index}`, attentionId, 1_000 + index, OFFSET, USER],
      );
    }
    s.advance();
    expect(await register(contact, attentionId, 'P-05')).toEqual({
      ok: false,
      error: 'LIMITE_DE_CONTACTOS',
    });
    expect(await events(s, attentionId)).toHaveLength(MAX_CONTACT_EVENTS);
  });

  it('writes nothing when the pending operation cannot be queued (ONE transaction)', async () => {
    const { s, contact } = build({ recordFails: true });
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    const revision = (await attentionOf(s, attentionId))!.localRevision;
    s.advance();
    await expect(register(contact, attentionId, 'P-05')).rejects.toThrow();
    expect(await events(s, attentionId)).toHaveLength(0);
    expect((await attentionOf(s, attentionId))!.localRevision).toBe(revision);
  });
});

describe('a contact of an earlier evaluation does not settle the stage of a new one (D13-04)', () => {
  it('asks again for the stage after a new measurement, but not for the confirmation', async () => {
    const { s, contact } = build();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    s.advance();
    await register(contact, attentionId, 'P-05');
    await register(contact, attentionId, 'P-07');
    const settled = await contact.loadPrompt(attentionId, USER, 'P-07');
    expect(settled.ok && settled.prompt.settled).toBe(true);
    await measure(s, attentionId, STAGE_III());
    const stage = await contact.loadPrompt(attentionId, USER, 'P-07');
    expect(stage.ok && stage.prompt.settled).toBe(false);
    const confirmation = await contact.loadPrompt(attentionId, USER, 'P-05');
    expect(confirmation.ok && confirmation.prompt.settled).toBe(true);
  });
});

describe('the pending operation carries the contacts (BR-SYNC-03, CA-13.9, CA-13.10)', () => {
  it('has the contact as a CONTACTO event with only its reason, and nothing of the patient', async () => {
    const { s, contact } = build();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    s.advance();
    await register(contact, attentionId, 'P-05');
    const rows = await outbox(s);
    const last = rows[rows.length - 1]!;
    expect(last.operation).toBe('create');
    const contacts = last.body.atencion.eventos.filter((event) => event.clase === 'CONTACTO');
    expect(contacts).toHaveLength(1);
    expect(contacts[0]).toMatchObject({
      clase: 'CONTACTO',
      parametroVersionId: null,
      contenidoVersionId: null,
      corrigeEventoId: null,
      motivoCorreccion: null,
      contacto: { motivo: 'CONFIRMACION_HPP' },
    });
    expect(Object.keys((contacts[0] as { contacto: object }).contacto)).toEqual(['motivo']);
    expect(last.payload_revision).toBe((await attentionOf(s, attentionId))!.localRevision);
  });

  it('keeps the contacts in the body of every later change (a new measurement)', async () => {
    const { s, contact } = build();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    s.advance();
    await register(contact, attentionId, 'P-05');
    await measure(s, attentionId, STAGE_III());
    const rows = await outbox(s);
    const last = rows[rows.length - 1]!;
    expect(last.body.atencion.eventos.filter((event) => event.clase === 'CONTACTO')).toHaveLength(
      1,
    );
    expect(
      last.body.atencion.eventos.filter((event) => event.clase === 'HPP_MEDICION'),
    ).toHaveLength(2);
  });

  it('works with no network: the sync pass is only asked, never awaited', async () => {
    const { s, contact } = build();
    const attentionId = await s.startWithPatient();
    await measure(s, attentionId, STAGE_II());
    s.advance();
    const result = await contact.register(
      { attentionId, userId: USER, screen: 'P-05' },
      () => new Promise<never>(() => undefined) as unknown as void,
    );
    expect(result).toMatchObject({ ok: true, saved: true });
    expect((await outbox(s)).length).toBeGreaterThan(0);
  });
});
