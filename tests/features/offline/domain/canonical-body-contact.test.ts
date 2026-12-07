/**
 * Tests for the contacts with the Hospital Padrino in the canonical body (contract v5, HU-13): the
 * local contacts are rebuilt as the body that the shared contract describes (the same text and the
 * same fingerprint as the server), each one travels as a `CONTACTO` event with its reason and no
 * versions or correction, and the bodies of the earlier versions keep their text.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  newContactEvent,
  type ContactEvent,
  type ContactReason,
} from '../../../../src/features/atencion/domain';
import { snapshotOfRecords } from '../../../../src/features/atencion/infrastructure/attention-change';
import {
  BODY_CONTACT_REASONS,
  buildAttentionBody,
  fingerprintOf,
  normalizeAttentionBody,
  serializeCanonical,
  type AttentionSnapshot,
} from '../../../../src/features/offline/domain/canonical-body';
import {
  contactOf,
  contractCase,
  hashedBodyOf,
  loadContract,
  nodeSha256,
} from '../../../support/hpp-contract';

const OPENED_AT = Date.UTC(2026, 11, 3, 20, 42, 10, 123);
// 15:50:00 y 15:58:00 en Colombia: el instante de los contactos del caso del contrato.
const FIRST_AT = Date.UTC(2026, 11, 3, 20, 50, 0, 0);
const SECOND_AT = Date.UTC(2026, 11, 3, 20, 58, 0, 0);
const ATTENTION = 'a0000001-0000-4000-8000-000000000001';
const FIRST_ID = '80000001-0000-4000-8000-000000000001';
const SECOND_ID = '80000002-0000-4000-8000-000000000002';

const contact = (
  eventId: string,
  reason: ContactReason,
  occurredAt: number,
  recordedSeq: number,
): ContactEvent => ({
  ...newContactEvent({
    eventId,
    attentionId: ATTENTION,
    userId: 'user-1',
    occurredAt,
    offsetMin: -300,
    reason,
  }),
  recordedSeq,
});

const contacts = (): readonly [ContactEvent, ContactEvent] => [
  contact(FIRST_ID, 'HPP_CONFIRMATION', FIRST_AT, 1),
  contact(SECOND_ID, 'STAGE', SECOND_AT, 2),
];

const snapshotWith = (events: readonly ContactEvent[]): AttentionSnapshot =>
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
    auditEntries: [],
    measurementEvents: [],
    activationEvents: [],
    contactEvents: events,
    treatmentEvents: [],
  });

describe('the local contacts rebuild the body of the shared contract', () => {
  it('contacto_200: same body, same canonical text, same fingerprint as the server', async () => {
    const built = buildAttentionBody(snapshotWith(contacts()));
    const wire = normalizeAttentionBody(hashedBodyOf(contractCase('contacto_200').peticion));
    expect(built).toEqual(wire);
    const expected = loadContract().canonicos.find((item) => item.caso === 'contacto_200');
    expect(expected).toBeDefined();
    expect(serializeCanonical(built)).toBe(expected?.canonico);
    expect(await fingerprintOf(built, nodeSha256)).toBe(expected?.huella);
  });

  it('is part of contract version 5 or later', () => {
    expect(loadContract().version).toBeGreaterThanOrEqual(5);
  });
});

describe('the contact in the body', () => {
  it('carries the reason of the notice, nothing else', () => {
    const body = buildAttentionBody(snapshotWith(contacts()));
    const events = body.atencion.eventos.filter((event) => event.clase === 'CONTACTO');
    expect(events.map((event) => contactOf(event))).toEqual([
      { motivo: 'CONFIRMACION_HPP' },
      { motivo: 'ESTADIO' },
    ]);
    expect(Object.keys(events[0] ?? {}).sort()).toEqual(
      [
        'id',
        'clase',
        'sucedidoEn',
        'parametroVersionId',
        'contenidoVersionId',
        'corrigeEventoId',
        'motivoCorreccion',
        'contacto',
      ].sort(),
    );
  });

  it('never corrects another event and never carries versions', () => {
    const body = buildAttentionBody(snapshotWith(contacts()));
    for (const event of body.atencion.eventos.filter((item) => item.clase === 'CONTACTO')) {
      expect(event).toMatchObject({
        corrigeEventoId: null,
        motivoCorreccion: null,
        parametroVersionId: null,
        contenidoVersionId: null,
      });
    }
  });

  it('names the two reasons of the contract and no patient data travels with them', () => {
    expect([...BODY_CONTACT_REASONS]).toEqual(['CONFIRMACION_HPP', 'ESTADIO']);
    const text = serializeCanonical(buildAttentionBody(snapshotWith(contacts())));
    expect(text).toContain('"contacto":{"motivo":"CONFIRMACION_HPP"}');
    expect(text).toContain('"contacto":{"motivo":"ESTADIO"}');
  });

  it('writes the hour of the contact with the offset of the device', () => {
    const body = buildAttentionBody(snapshotWith(contacts()));
    expect(body.atencion.eventos.map((event) => event.sucedidoEn).slice(1)).toEqual([
      '2026-12-03T15:50:00.000-05:00',
      '2026-12-03T15:58:00.000-05:00',
    ]);
  });

  it('keeps the events in order by instant whatever the order they were given in', () => {
    const [first, second] = contacts();
    const forward = buildAttentionBody(snapshotWith([first, second]));
    const backward = buildAttentionBody(snapshotWith([second, first]));
    expect(backward).toEqual(forward);
    expect(forward.atencion.eventos.map((event) => event.id).slice(1)).toEqual([
      FIRST_ID,
      SECOND_ID,
    ]);
  });

  it('sends every contact of the attention, more than one for the same reason', () => {
    const [first] = contacts();
    const again = contact('80000003-0000-4000-8000-000000000003', 'HPP_CONFIRMATION', SECOND_AT, 3);
    const body = buildAttentionBody(snapshotWith([first, again]));
    expect(
      body.atencion.eventos.filter((event) => event.clase === 'CONTACTO').map((e) => contactOf(e)),
    ).toEqual([{ motivo: 'CONFIRMACION_HPP' }, { motivo: 'CONFIRMACION_HPP' }]);
  });

  it('is idempotent when normalized', () => {
    const body = buildAttentionBody(snapshotWith(contacts()));
    expect(normalizeAttentionBody(body)).toEqual(body);
  });
});

describe('the earlier versions keep their text', () => {
  it('an attention without contacts has the same body as in version 4', () => {
    const body = buildAttentionBody(snapshotWith([]));
    expect(body.atencion.eventos.map((event) => event.clase)).toEqual(['HPP_INICIO']);
    expect(serializeCanonical(body)).not.toContain('CONTACTO');
    expect(serializeCanonical(body)).not.toContain('contacto');
  });

  it.each([
    'crear_201',
    'actualizar_200',
    'datos_basicos_200',
    'medicion_200',
    'medicion_minima_200',
    'activacion_200',
  ])('the canonical text and fingerprint of %s do not change', async (caseId) => {
    const body = hashedBodyOf(contractCase(caseId).peticion);
    const expected = loadContract().canonicos.find((item) => item.caso === caseId);
    expect(serializeCanonical(body)).toBe(expected?.canonico);
    expect(await fingerprintOf(body, nodeSha256)).toBe(expected?.huella);
  });
});
