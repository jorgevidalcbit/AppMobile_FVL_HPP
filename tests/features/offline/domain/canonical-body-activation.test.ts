/**
 * Tests for the activation of the team in the canonical body (contract v4, HU-11): the local activation
 * is rebuilt as the body that the shared contract describes (the same text and the same fingerprint as
 * the server), the leader travels as `LIDER` in the audit, the events keep their order and the bodies
 * of the earlier versions keep their text.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  newActivationCorrection,
  newActivationEvent,
  type ActivationEvent,
  type AuditEntry,
} from '../../../../src/features/atencion/domain';
import { snapshotOfRecords } from '../../../../src/features/atencion/infrastructure/attention-change';
import {
  BODY_AUDIT_FIELDS,
  buildAttentionBody,
  fingerprintOf,
  normalizeAttentionBody,
  serializeCanonical,
  type AttentionSnapshot,
} from '../../../../src/features/offline/domain/canonical-body';
import {
  activationOf,
  contractCase,
  hashedBodyOf,
  loadContract,
  nodeSha256,
} from '../../../support/hpp-contract';

const OPENED_AT = Date.UTC(2026, 11, 3, 20, 42, 10, 123);
// 15:55:00 y 15:56:30 en Colombia: el instante de las activaciones del caso del contrato.
const FIRST_AT = Date.UTC(2026, 11, 3, 20, 55, 0, 0);
const SECOND_AT = Date.UTC(2026, 11, 3, 20, 56, 30, 0);
const ATTENTION = 'a0000001-0000-4000-8000-000000000001';
const FIRST_ID = '70000001-0000-4000-8000-000000000001';
const SECOND_ID = '70000002-0000-4000-8000-000000000002';
const LEADER = 'Dra. Perez (ginecologia)';

const activations = (): readonly [ActivationEvent, ActivationEvent] => {
  const first = {
    ...newActivationEvent({
      eventId: FIRST_ID,
      attentionId: ATTENTION,
      userId: 'user-1',
      occurredAt: FIRST_AT,
      offsetMin: -300,
      teamDefined: false,
      leader: LEADER,
    }),
    recordedSeq: 2,
  };
  const second = {
    ...newActivationCorrection({
      eventId: SECOND_ID,
      head: first,
      userId: 'user-1',
      occurredAt: SECOND_AT,
      offsetMin: -300,
      teamDefined: true,
      leader: LEADER,
    }),
    recordedSeq: 3,
  };
  return [first, second];
};

const audit: AuditEntry = {
  auditId: '90000001-0000-4000-8000-000000000001',
  attentionId: ATTENTION,
  eventId: FIRST_ID,
  field: 'LEADER',
  previousValue: null,
  newValue: LEADER,
  occurredAt: FIRST_AT,
  offsetMin: -300,
  userId: 'user-1',
  recordedSeq: 1,
};

const snapshotWith = (
  events: readonly ActivationEvent[],
  audits: readonly AuditEntry[],
): AttentionSnapshot =>
  snapshotOfRecords({
    attention: {
      attentionId: ATTENTION,
      visitId: 'b0000001-0000-4000-8000-000000000001',
      userId: 'user-1',
      openedAt: OPENED_AT,
      openedOffsetMin: -300,
      closedAt: null,
      closedOffsetMin: null,
      visitState: 'OPEN',
      currentStep: 'P07',
      localRevision: 4,
      syncedRevision: 0,
      serverVersion: null,
      conflict: null,
    },
    stateChanges: [
      {
        id: 'c0000001-0000-4000-8000-000000000001',
        attentionId: ATTENTION,
        ord: 1,
        state: 'OPEN',
        occurredAt: OPENED_AT,
        offsetMin: -300,
        userId: 'user-1',
        reason: null,
        continuesAttention: null,
      },
    ],
    startEvents: [
      {
        eventId: 'd0000001-0000-4000-8000-000000000001',
        attentionId: ATTENTION,
        class: 'HPP_INICIO',
        occurredAt: OPENED_AT,
        offsetMin: -300,
        userId: 'user-1',
        parameterVersionId: null,
        contentVersionId: null,
        correctsEventId: null,
        correctionReason: null,
        recordedSeq: 1,
        complexity: 'LOW',
        birthDate: null,
        weightTenthsKg: null,
      },
    ],
    auditEntries: audits,
    measurementEvents: [],
    activationEvents: events,
    contactEvents: [],
    treatmentEvents: [],
  });

describe('a local activation rebuilds the body of the shared contract', () => {
  it('activacion_200: same body, same canonical text, same fingerprint as the server', async () => {
    const built = buildAttentionBody(snapshotWith(activations(), [audit]));
    const wire = normalizeAttentionBody(hashedBodyOf(contractCase('activacion_200').peticion));
    expect(built).toEqual(wire);
    const expected = loadContract().canonicos.find((item) => item.caso === 'activacion_200');
    expect(expected).toBeDefined();
    expect(serializeCanonical(built)).toBe(expected?.canonico);
    expect(await fingerprintOf(built, nodeSha256)).toBe(expected?.huella);
  });

  it('is part of contract version 4 or later', () => {
    expect(loadContract().version).toBeGreaterThanOrEqual(4);
  });
});

describe('the activation in the body', () => {
  it('carries the mark and the leader, nothing else', () => {
    const body = buildAttentionBody(snapshotWith(activations(), [audit]));
    const events = body.atencion.eventos.filter((event) => event.clase === 'HPP_ACTIVACION');
    expect(events.map((event) => activationOf(event))).toEqual([
      { equipoDefinido: false, lider: LEADER },
      { equipoDefinido: true, lider: LEADER },
    ]);
    expect(Object.keys(activationOf(events[0])).sort()).toEqual(['equipoDefinido', 'lider']);
    expect(Object.keys(events[0] ?? {}).sort()).toEqual(
      [
        'id',
        'clase',
        'sucedidoEn',
        'parametroVersionId',
        'contenidoVersionId',
        'corrigeEventoId',
        'motivoCorreccion',
        'activacion',
      ].sort(),
    );
  });

  it('says in the second event that it corrects the first and why', () => {
    const body = buildAttentionBody(snapshotWith(activations(), [audit]));
    const second = body.atencion.eventos.find((event) => event.id === SECOND_ID);
    expect(second).toMatchObject({
      corrigeEventoId: FIRST_ID,
      motivoCorreccion: 'EQUIPO_DEFINIDO',
      parametroVersionId: null,
      contenidoVersionId: null,
    });
  });

  it('writes a missing leader as null, never as an empty text', () => {
    const [first] = activations();
    const body = buildAttentionBody(snapshotWith([{ ...first, leader: null }], []));
    expect(activationOf(body.atencion.eventos[1])).toEqual({
      equipoDefinido: false,
      lider: null,
    });
    expect(serializeCanonical(body)).toContain('"lider":null');
  });

  it('names the audited field LIDER, which is one of the fields of the contract', () => {
    expect([...BODY_AUDIT_FIELDS]).toEqual(['NACIMIENTO_FECHA', 'PESO_KG', 'LIDER']);
    const body = buildAttentionBody(snapshotWith(activations(), [audit]));
    expect(body.atencion.auditoria).toEqual([
      {
        id: audit.auditId,
        eventoId: FIRST_ID,
        campo: 'LIDER',
        valorAnterior: null,
        valorNuevo: LEADER,
        ocurridoEn: '2026-12-03T15:55:00.000-05:00',
      },
    ]);
  });

  it('keeps the events in order by instant whatever the order they were given in', () => {
    const [first, second] = activations();
    const forward = buildAttentionBody(snapshotWith([first, second], [audit]));
    const backward = buildAttentionBody(snapshotWith([second, first], [audit]));
    expect(backward).toEqual(forward);
    expect(forward.atencion.eventos.map((event) => event.id).slice(1)).toEqual([
      FIRST_ID,
      SECOND_ID,
    ]);
  });

  it('is idempotent when normalized', () => {
    const body = buildAttentionBody(snapshotWith(activations(), [audit]));
    expect(normalizeAttentionBody(body)).toEqual(body);
  });
});

describe('the earlier versions keep their text', () => {
  it('an attention without activation has the same body as in version 3', () => {
    const body = buildAttentionBody(snapshotWith([], []));
    expect(body.atencion.eventos.map((event) => event.clase)).toEqual(['HPP_INICIO']);
    expect(serializeCanonical(body)).not.toContain('activacion');
    expect(serializeCanonical(body)).not.toContain('LIDER');
  });

  it.each([
    'crear_201',
    'actualizar_200',
    'datos_basicos_200',
    'medicion_200',
    'medicion_minima_200',
  ])('the canonical text and fingerprint of %s do not change', async (caseId) => {
    const body = hashedBodyOf(contractCase(caseId).peticion);
    const expected = loadContract().canonicos.find((item) => item.caso === caseId);
    expect(serializeCanonical(body)).toBe(expected?.canonico);
    expect(await fingerprintOf(body, nodeSha256)).toBe(expected?.huella);
  });
});
