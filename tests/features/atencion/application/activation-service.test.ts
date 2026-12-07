/**
 * Tests for the activation of the team (HU-11, E-07 for the leader): what P-07 reads, and the save of
 * the leader and of «Hecho». A save is ONE event that corrects the head of the chain, the audit of the
 * leader when it changed, the new revision and the pending operation, written in ONE transaction;
 * saving the same values writes nothing; the team is never un-defined; and what is queued is exactly
 * what the local database holds (CA-11.3 to CA-11.7).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { createClock } from '../../../../src/core/runtime/clock';
import { createSha256 } from '../../../../src/core/runtime';
import { createActivationService } from '../../../../src/features/atencion/application/activation-service';
import { createAttentionService } from '../../../../src/features/atencion/application/attention-service';
import { createPatientDataService } from '../../../../src/features/atencion/application/patient-data-service';
import type { ChangeRecorder } from '../../../../src/features/atencion/application/ports';
import { MAX_ACTIVATION_EVENTS, replayAudit } from '../../../../src/features/atencion/domain';
import {
  createChangePreparer,
  createUpdatePreparer,
  snapshotOfRecords,
} from '../../../../src/features/atencion/infrastructure/attention-change';
import { createSqliteAttentionRepository } from '../../../../src/features/atencion/infrastructure/sqlite-attention-repository';
import { buildAttentionBody } from '../../../../src/features/offline/domain/canonical-body';
import { createTestOffline } from '../../../support/offline-fakes';
import { createSqliteDouble } from '../../../support/sqlite-double';

const OPENED = Date.UTC(2026, 11, 4, 3, 15);
const OFFSET = -300;
const USER = 'user-1';
const OTHER_USER = 'user-2';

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
    readonly beforePrepare?: (attentionId: string) => Promise<void>;
  } = {},
) => {
  const offline = createTestOffline({ double: createSqliteDouble() });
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
  const activation = createActivationService({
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
  const patientData = createPatientDataService({
    unitOfWork: offline.services.unitOfWork,
    repository,
    reader: offline.services.reader,
    prepareUpdate,
    recordChange: offline.services.recordChange,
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
  return { ...offline, repository, activation, patientData, count, start, advance, database };
};

type Setup = ReturnType<typeof setup>;

const input = (attentionId: string, leader: string, markDone = false, userId = USER) => ({
  attentionId,
  userId,
  leader,
  markDone,
});

const chainOf = async (s: Setup, attentionId: string) =>
  s.repository.activationChainOf(await s.services.reader(), attentionId);

const auditOf = async (s: Setup, attentionId: string) =>
  s.repository.auditEntriesOf(await s.services.reader(), attentionId);

const attentionOf = async (s: Setup, attentionId: string) =>
  s.repository.find(await s.services.reader(), attentionId);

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

describe('ActivationService.load (P-07)', () => {
  it('shows an attention without activation: team not defined, no leader, no time', async () => {
    const s = setup();
    const attentionId = await s.start('MEDIUM_HIGH');
    expect(await s.activation.load(attentionId, USER)).toEqual({
      ok: true,
      view: {
        activation: { teamDefined: false, leader: null },
        level: 'MEDIUM_HIGH',
        doneAt: null,
        open: true,
      },
    });
  });

  it('is not found for an attention that is not on the device or belongs to someone else', async () => {
    const s = setup();
    const attentionId = await s.start();
    expect(await s.activation.load('a0000099-0000-4000-8000-000000000000', USER)).toEqual({
      ok: false,
      error: 'ATENCION_NO_ENCONTRADA',
    });
    expect(await s.activation.load(attentionId, OTHER_USER)).toEqual({
      ok: false,
      error: 'ATENCION_NO_ENCONTRADA',
    });
  });

  it('shows the leader, the mark and the time of «Hecho» that were saved', async () => {
    const s = setup();
    const attentionId = await s.start();
    s.advance();
    await s.activation.save(input(attentionId, 'Dra. Perez'));
    s.advance();
    await s.activation.save(input(attentionId, 'Dra. Perez', true));
    s.advance();
    await s.activation.save(input(attentionId, 'Dr. Gomez'));
    expect(await s.activation.load(attentionId, USER)).toEqual({
      ok: true,
      view: {
        activation: { teamDefined: true, leader: 'Dr. Gomez' },
        level: 'LOW',
        doneAt: { occurredAt: OPENED + 120_000, offsetMin: OFFSET },
        open: true,
      },
    });
  });

  it('can be read in a closed attention, which is no longer open', async () => {
    const s = setup();
    const attentionId = await s.start();
    await s.activation.save(input(attentionId, 'Dra. Perez'));
    await (
      await s.database()
    ).run(
      "UPDATE attention SET visit_state = 'CLOSED', closed_at = ?, closed_offset_min = ? WHERE attention_id = ?",
      [OPENED + 1, OFFSET, attentionId],
    );
    expect(await s.activation.load(attentionId, USER)).toMatchObject({
      ok: true,
      view: { activation: { leader: 'Dra. Perez' }, open: false },
    });
  });
});

describe('ActivationService.save · the first save (CA-11.3, CA-11.4, CA-11.6)', () => {
  it('writes the original event, the audit of the leader, the revision and the step', async () => {
    const s = setup();
    const attentionId = await s.start();
    s.advance();
    expect(await s.activation.save(input(attentionId, '  Dra.  Perez '))).toEqual({
      ok: true,
      changed: true,
      activation: { teamDefined: false, leader: 'Dra. Perez' },
      doneAt: null,
    });
    const chain = await chainOf(s, attentionId);
    expect(chain).toHaveLength(1);
    expect(chain[0]).toMatchObject({
      class: 'HPP_ACTIVACION',
      correctsEventId: null,
      correctionReason: null,
      teamDefined: false,
      leader: 'Dra. Perez',
      occurredAt: OPENED + 60_000,
      offsetMin: OFFSET,
      userId: USER,
      parameterVersionId: null,
      contentVersionId: null,
    });
    const audit = await auditOf(s, attentionId);
    expect(audit.map((entry) => [entry.field, entry.previousValue, entry.newValue])).toEqual([
      ['LEADER', null, 'Dra. Perez'],
    ]);
    expect(audit[0]).toMatchObject({
      eventId: chain[0]?.eventId,
      occurredAt: OPENED + 60_000,
      userId: USER,
    });
    expect(await attentionOf(s, attentionId)).toMatchObject({
      localRevision: 2,
      currentStep: 'P07',
    });
  });

  it('writes the original with the team defined when «Hecho» is the first thing saved', async () => {
    const s = setup();
    const attentionId = await s.start();
    await s.activation.save(input(attentionId, '', true));
    const chain = await chainOf(s, attentionId);
    expect(chain).toHaveLength(1);
    expect(chain[0]).toMatchObject({ correctsEventId: null, teamDefined: true, leader: null });
    expect(await s.count('audit_entry')).toBe(0);
  });

  it('writes one event with the leader and the mark when both come together', async () => {
    const s = setup();
    const attentionId = await s.start();
    await s.activation.save(input(attentionId, 'Dra. Perez', true));
    const chain = await chainOf(s, attentionId);
    expect(chain).toHaveLength(1);
    expect(chain[0]).toMatchObject({ teamDefined: true, leader: 'Dra. Perez' });
    expect(await s.count('audit_entry')).toBe(1);
  });
});

describe('ActivationService.save · later saves (CA-11.6)', () => {
  it('corrects the head: «Hecho» says the team was defined, a new leader says the leader changed', async () => {
    const s = setup();
    const attentionId = await s.start();
    await s.activation.save(input(attentionId, 'Dra. Perez'));
    s.advance();
    await s.activation.save(input(attentionId, 'Dra. Perez', true));
    s.advance();
    await s.activation.save(input(attentionId, 'Dr. Gomez', true));
    const chain = await chainOf(s, attentionId);
    expect(chain.map((event) => [event.correctionReason, event.teamDefined, event.leader])).toEqual(
      [
        [null, false, 'Dra. Perez'],
        ['EQUIPO_DEFINIDO', true, 'Dra. Perez'],
        ['CAMBIO_DE_LIDER', true, 'Dr. Gomez'],
      ],
    );
    expect(chain[1]?.correctsEventId).toBe(chain[0]?.eventId);
    expect(chain[2]?.correctsEventId).toBe(chain[1]?.eventId);
    // «Hecho» sin cambiar el líder no audita nada; el cambio de líder audita de un valor a otro.
    const audit = await auditOf(s, attentionId);
    expect(audit.map((entry) => [entry.previousValue, entry.newValue])).toEqual([
      [null, 'Dra. Perez'],
      ['Dra. Perez', 'Dr. Gomez'],
    ]);
    expect(audit[1]?.eventId).toBe(chain[2]?.eventId);
  });

  it('audits the clearing of the leader and replays to the value that stands (CA-E07.7)', async () => {
    const s = setup();
    const attentionId = await s.start();
    await s.activation.save(input(attentionId, 'Dra. Perez'));
    await s.activation.save(input(attentionId, 'Dr. Gomez'));
    await s.activation.save(input(attentionId, ''));
    await s.activation.save(input(attentionId, 'Enf. Ruiz'));
    const audit = await auditOf(s, attentionId);
    expect(audit.map((entry) => [entry.previousValue, entry.newValue])).toEqual([
      [null, 'Dra. Perez'],
      ['Dra. Perez', 'Dr. Gomez'],
      ['Dr. Gomez', null],
      [null, 'Enf. Ruiz'],
    ]);
    expect(replayAudit(audit)?.LEADER).toBe('Enf. Ruiz');
    expect(await s.activation.load(attentionId, USER)).toMatchObject({
      view: { activation: { leader: 'Enf. Ruiz' } },
    });
  });

  it('writes nothing when the same values are saved again', async () => {
    const s = setup();
    const attentionId = await s.start();
    await s.activation.save(input(attentionId, 'Dra. Perez', true));
    const afterSave = spy();
    const before = {
      events: await s.count('clinical_event'),
      audit: await s.count('audit_entry'),
      outbox: (await outbox(s)).length,
      attention: await attentionOf(s, attentionId),
    };
    expect(await s.activation.save(input(attentionId, ' Dra. Perez ', true), afterSave.fn)).toEqual(
      {
        ok: true,
        changed: false,
        activation: { teamDefined: true, leader: 'Dra. Perez' },
        doneAt: { occurredAt: OPENED, offsetMin: OFFSET },
      },
    );
    expect({
      events: await s.count('clinical_event'),
      audit: await s.count('audit_entry'),
      outbox: (await outbox(s)).length,
      attention: await attentionOf(s, attentionId),
    }).toEqual(before);
    expect(afterSave.state.calls).toBe(0);
  });

  it('never un-defines the team: «Hecho» left unmarked keeps it defined', async () => {
    const s = setup();
    const attentionId = await s.start();
    await s.activation.save(input(attentionId, 'Dra. Perez', true));
    expect(await s.activation.save(input(attentionId, 'Dr. Gomez', false))).toMatchObject({
      ok: true,
      changed: true,
      activation: { teamDefined: true, leader: 'Dr. Gomez' },
    });
  });
});

describe('ActivationService.save · the moment of «Hecho» (CA-11.3)', () => {
  it('is told in the answer and kept when the leader changes later', async () => {
    const s = setup();
    const attentionId = await s.start();
    s.advance();
    await s.activation.save(input(attentionId, 'Dra. Perez'));
    s.advance();
    expect(await s.activation.save(input(attentionId, 'Dra. Perez', true))).toMatchObject({
      doneAt: { occurredAt: OPENED + 120_000, offsetMin: OFFSET },
    });
    s.advance();
    expect(await s.activation.save(input(attentionId, 'Dr. Gomez'))).toMatchObject({
      doneAt: { occurredAt: OPENED + 120_000, offsetMin: OFFSET },
    });
  });
});

describe('ActivationService.save · what is refused', () => {
  const nothingWritten = async (s: Setup) => {
    expect(await s.count('clinical_event')).toBe(1);
    expect(await s.count('event_activation')).toBe(0);
    expect(await s.count('audit_entry')).toBe(0);
    expect((await outbox(s)).length).toBe(1);
  };

  it.each([
    ['too long', 'a'.repeat(41), 'LEADER_TOO_LONG'],
    ['with markup', '<b>Dra</b>', 'LEADER_INVALID'],
    ['with a line break', 'Dra\nPerez', 'LEADER_INVALID'],
  ])('a leader %s', async (_name, leader, reason) => {
    const s = setup();
    const attentionId = await s.start();
    expect(await s.activation.save(input(attentionId, leader, true))).toEqual({
      ok: false,
      error: 'LIDER_INVALIDO',
      reason,
    });
    await nothingWritten(s);
  });

  it('an attention of another user, as if it did not exist', async () => {
    const s = setup();
    const attentionId = await s.start();
    expect(await s.activation.save(input(attentionId, 'Dra. Perez', true, OTHER_USER))).toEqual({
      ok: false,
      error: 'ATENCION_NO_ENCONTRADA',
    });
    await nothingWritten(s);
  });

  it('an attention that is not on the device', async () => {
    const s = setup();
    expect(
      await s.activation.save(input('a0000099-0000-4000-8000-000000000000', 'Dra. Perez')),
    ).toEqual({ ok: false, error: 'ATENCION_NO_ENCONTRADA' });
  });

  it('a closed attention, which is read-only', async () => {
    const s = setup();
    const attentionId = await s.start();
    await (
      await s.database()
    ).run(
      "UPDATE attention SET visit_state = 'CLOSED', closed_at = ?, closed_offset_min = ? WHERE attention_id = ?",
      [OPENED + 1, OFFSET, attentionId],
    );
    expect(await s.activation.save(input(attentionId, 'Dra. Perez', true))).toEqual({
      ok: false,
      error: 'ATENCION_CERRADA',
    });
    await nothingWritten(s);
  });

  it('the activation number 101 of one attention', async () => {
    const s = setup();
    const attentionId = await s.start();
    for (let index = 1; index <= MAX_ACTIVATION_EVENTS; index += 1) {
      const saved = await s.activation.save(input(attentionId, `Lider ${index.toString()}`));
      expect(saved).toMatchObject({ ok: true, changed: true });
    }
    expect(await s.activation.save(input(attentionId, 'Lider de mas'))).toEqual({
      ok: false,
      error: 'LIMITE_DE_ACTIVACIONES',
    });
    expect(await s.count('event_activation')).toBe(MAX_ACTIVATION_EVENTS);
    // Con los mismos valores todavía responde sin cambios en vez de reclamar el tope.
    expect(
      await s.activation.save(input(attentionId, `Lider ${MAX_ACTIVATION_EVENTS.toString()}`)),
    ).toMatchObject({ ok: true, changed: false });
  });
});

describe('ActivationService.save · all or nothing (CA-11.7)', () => {
  it('leaves no change at all when the pending operation cannot be saved', async () => {
    const s = setup({ recordFails: true });
    const attentionId = await s.start();
    const afterSave = spy();
    await expect(
      s.activation.save(input(attentionId, 'Dra. Perez', true), afterSave.fn),
    ).rejects.toMatchObject({ code: 'storage' });
    expect(await s.count('clinical_event')).toBe(1);
    expect(await s.count('event_activation')).toBe(0);
    expect(await s.count('audit_entry')).toBe(0);
    expect(await attentionOf(s, attentionId)).toMatchObject({
      localRevision: 1,
      currentStep: 'P01',
    });
    expect(afterSave.state.calls).toBe(0);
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
    await expect(s.activation.save(input(attentionId, 'Dra. Perez'))).rejects.toMatchObject({
      code: 'storage',
    });
    expect(await s.count('event_activation')).toBe(0);
    expect(await s.count('audit_entry')).toBe(0);
    expect(await attentionOf(s, attentionId)).toMatchObject({ localRevision: 2 });
  });

  it('asks for the sync pass once, after the commit, and a failure of that request undoes nothing', async () => {
    const s = setup();
    const attentionId = await s.start();
    const afterSave = spy();
    await s.activation.save(input(attentionId, 'Dra. Perez'), afterSave.fn);
    expect(afterSave.state.calls).toBe(1);
    expect(
      await s.activation.save(input(attentionId, 'Dr. Gomez'), () => {
        throw new Error('sin red');
      }),
    ).toMatchObject({ ok: true, changed: true });
    expect(await s.count('event_activation')).toBe(2);
  });
});

describe('the pending operation carries the whole body (BR-SYNC-03)', () => {
  it('is exactly the body rebuilt from the local database, with the activation and its audit', async () => {
    const s = setup();
    const attentionId = await s.start();
    s.advance();
    await s.activation.save(input(attentionId, 'Dra. Perez'));
    s.advance();
    await s.activation.save(input(attentionId, 'Dra. Perez', true));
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
    expect(last.operation).toBe('create');
    const events = last.body.atencion.eventos.filter((event) => event.clase === 'HPP_ACTIVACION');
    expect(events).toHaveLength(2);
    expect(last.body.atencion.auditoria.map((audit) => audit.campo)).toEqual(['LIDER']);
    expect(last.body.atencion.pasoActual).toBe('P07');
  });

  it('keeps the activation in the body of a later change of the patient data', async () => {
    const s = setup();
    const attentionId = await s.start();
    await s.activation.save(input(attentionId, 'Dra. Perez', true));
    s.advance();
    await s.patientData.save({
      attentionId,
      data: { birthDate: '1994-03-07', weightTenthsKg: 655 },
      userId: USER,
    });
    const rows = await outbox(s);
    const last = rows[rows.length - 1]!;
    expect(
      last.body.atencion.eventos.filter((event) => event.clase === 'HPP_ACTIVACION'),
    ).toHaveLength(1);
    expect(last.body.atencion.auditoria.map((audit) => audit.campo).sort()).toEqual([
      'LIDER',
      'NACIMIENTO_FECHA',
      'PESO_KG',
    ]);
  });
});
