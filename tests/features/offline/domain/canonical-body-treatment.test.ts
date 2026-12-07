/**
 * Tests for the steps A-B-C and their medicines in the canonical body (contract v6, HU-14): the
 * local registrations are rebuilt as the body that the shared contract describes (the same text and
 * the same fingerprint as the server), each one travels as an `ACTUACION` event with its code, route
 * and dose number, a void is a new event that points to the wrong one with the fixed reason, and no
 * dose or patient data travels.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  newTreatmentMark,
  newTreatmentVoid,
  type TreatmentEvent,
  type TreatmentItem,
  type MisoprostolRoute,
} from '../../../../src/features/atencion/domain';
import { snapshotOfRecords } from '../../../../src/features/atencion/infrastructure/attention-change';
import {
  BODY_TREATMENT_CODES,
  BODY_TREATMENT_ROUTES,
  BODY_TREATMENT_VOID_REASON,
  buildAttentionBody,
  fingerprintOf,
  normalizeAttentionBody,
  serializeCanonical,
  type AttentionSnapshot,
} from '../../../../src/features/offline/domain/canonical-body';
import {
  contractCase,
  hashedBodyOf,
  loadContract,
  nodeSha256,
  treatmentOf,
} from '../../../support/hpp-contract';

const OPENED_AT = Date.UTC(2026, 11, 3, 20, 42, 10, 123);
const ATTENTION = 'a0000001-0000-4000-8000-000000000001';
const idOf = (n: number): string =>
  `50000${String(n).padStart(3, '0')}-0000-4000-8000-000000000${String(n).padStart(3, '0')}`;
// 15:5x en Colombia: el instante de cada evento del caso del contrato.
const atMinute = (minute: number): number => Date.UTC(2026, 11, 3, 20, minute, 0, 0);

const mark = (
  n: number,
  minute: number,
  item: TreatmentItem,
  route: MisoprostolRoute | null,
  ordinal: number | null,
): TreatmentEvent => ({
  ...newTreatmentMark({
    eventId: idOf(n),
    attentionId: ATTENTION,
    userId: 'user-1',
    occurredAt: atMinute(minute),
    offsetMin: -300,
    item,
    route,
    ordinal,
  }),
  recordedSeq: n,
});

const voidOf = (n: number, minute: number, target: TreatmentEvent): TreatmentEvent => ({
  ...newTreatmentVoid({
    eventId: idOf(n),
    target,
    userId: 'user-1',
    occurredAt: atMinute(minute),
    offsetMin: -300,
  }),
  recordedSeq: n,
});

// Los cinco eventos del caso `actuacion_200` del contrato.
const contractEvents = (): readonly TreatmentEvent[] => {
  const wrong = mark(2, 53, 'MISOPROSTOL', 'SUBLINGUAL', 1);
  return [
    mark(1, 52, 'AIRWAY', null, null),
    wrong,
    voidOf(3, 54, wrong),
    mark(4, 55, 'MISOPROSTOL', 'INTRARRECTAL', 2),
    mark(5, 56, 'OXYTOCIN', null, 1),
  ];
};

const snapshotWith = (events: readonly TreatmentEvent[]): AttentionSnapshot =>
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
      currentStep: 'P08',
      localRevision: 6,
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
    contactEvents: [],
    treatmentEvents: events,
  });

const actuationEvents = (events: readonly TreatmentEvent[]) =>
  buildAttentionBody(snapshotWith(events)).atencion.eventos.filter(
    (event) => event.clase === 'ACTUACION',
  );

describe('the local registrations rebuild the body of the shared contract', () => {
  it('actuacion_200: same body, same canonical text, same fingerprint as the server', async () => {
    const built = buildAttentionBody(snapshotWith(contractEvents()));
    const wire = normalizeAttentionBody(hashedBodyOf(contractCase('actuacion_200').peticion));
    expect(built).toEqual(wire);
    const expected = loadContract().canonicos.find((item) => item.caso === 'actuacion_200');
    expect(expected).toBeDefined();
    expect(serializeCanonical(built)).toBe(expected?.canonico);
    expect(await fingerprintOf(built, nodeSha256)).toBe(expected?.huella);
  });

  it('is part of contract version 6 or later', () => {
    expect(loadContract().version).toBeGreaterThanOrEqual(6);
  });
});

describe('the registration in the body', () => {
  it('carries domain, code, whether it was done, route and dose number, nothing else', () => {
    const events = actuationEvents(contractEvents());
    expect(events.map((event) => treatmentOf(event))).toEqual([
      {
        dominio: 'HPP_AB_CDE',
        codigo: 'VIA_AEREA_PERMEABLE',
        realizada: true,
        via: null,
        dosisOrdinal: null,
      },
      {
        dominio: 'HPP_AB_CDE',
        codigo: 'MISOPROSTOL',
        realizada: true,
        via: 'SUBLINGUAL',
        dosisOrdinal: 1,
      },
      {
        dominio: 'HPP_AB_CDE',
        codigo: 'MISOPROSTOL',
        realizada: false,
        via: 'SUBLINGUAL',
        dosisOrdinal: 1,
      },
      {
        dominio: 'HPP_AB_CDE',
        codigo: 'MISOPROSTOL',
        realizada: true,
        via: 'INTRARRECTAL',
        dosisOrdinal: 2,
      },
      {
        dominio: 'HPP_AB_CDE',
        codigo: 'OXITOCINA',
        realizada: true,
        via: null,
        dosisOrdinal: 1,
      },
    ]);
    expect(Object.keys(treatmentOf(events[0])).sort()).toEqual(
      ['codigo', 'dominio', 'dosisOrdinal', 'realizada', 'via'].sort(),
    );
    expect(Object.keys(events[0] ?? {}).sort()).toEqual(
      [
        'id',
        'clase',
        'sucedidoEn',
        'parametroVersionId',
        'contenidoVersionId',
        'corrigeEventoId',
        'motivoCorreccion',
        'actuacion',
      ].sort(),
    );
  });

  it('never carries versions and a registration never corrects another event', () => {
    for (const event of actuationEvents(contractEvents())) {
      expect(event).toMatchObject({ parametroVersionId: null, contenidoVersionId: null });
    }
    const registrations = actuationEvents(contractEvents()).filter(
      (event) => treatmentOf(event).realizada,
    );
    for (const event of registrations) {
      expect(event).toMatchObject({ corrigeEventoId: null, motivoCorreccion: null });
    }
  });

  it('a void is a new event that points to the wrong registration with the fixed reason', () => {
    const [, wrong, voided] = actuationEvents(contractEvents());
    expect(voided).toMatchObject({
      id: idOf(3),
      corrigeEventoId: wrong?.id,
      motivoCorreccion: 'ERROR_DE_REGISTRO',
    });
    expect(BODY_TREATMENT_VOID_REASON).toBe('ERROR_DE_REGISTRO');
    // La anulación repite código, vía y número del registro equivocado.
    expect({ ...treatmentOf(voided), realizada: true }).toEqual(treatmentOf(wrong));
    // El registro equivocado sigue en el cuerpo: no se borra.
    expect(wrong).toMatchObject({ id: idOf(2), corrigeEventoId: null });
  });

  it('names the codes and the routes of the contract', () => {
    expect([...BODY_TREATMENT_CODES]).toEqual([
      'VIA_AEREA_PERMEABLE',
      'OXIMETRIA_Y_VENTILACION',
      'ACCESOS_VENOSOS',
      'BOLO_DE_CRISTALOIDES',
      'OXITOCINA',
      'METILERGONOVINA',
      'MISOPROSTOL',
      'ACIDO_TRANEXAMICO',
      'SOLICITUD_DE_PARACLINICOS',
      'MASAJE_UTERINO',
    ]);
    expect([...BODY_TREATMENT_ROUTES]).toEqual(['SUBLINGUAL', 'INTRARRECTAL']);
  });

  it('maps every local item to a different code of the contract', () => {
    const items: readonly TreatmentItem[] = [
      'AIRWAY',
      'VENTILATION',
      'IV_ACCESS',
      'FLUID_BOLUS',
      'OXYTOCIN',
      'METHYLERGONOVINE',
      'MISOPROSTOL',
      'TRANEXAMIC_ACID',
      'LAB_REQUEST',
      'UTERINE_MASSAGE',
    ];
    const codes = actuationEvents(
      items.map((item, index) => mark(index + 1, 52, item, null, null)),
    ).map((event) => treatmentOf(event).codigo);
    expect(new Set(codes).size).toBe(items.length);
    expect(codes.every((code) => (BODY_TREATMENT_CODES as readonly string[]).includes(code))).toBe(
      true,
    );
  });

  it('no dose and no patient data travel with the registrations', () => {
    const text = serializeCanonical(buildAttentionBody(snapshotWith(contractEvents())));
    expect(text).not.toMatch(/dosis"|mg|ug|mcg|\bmL\b/);
    expect(text).toContain('"dosisOrdinal":2');
  });

  it('writes the hour of the registration with the offset of the device', () => {
    const hours = actuationEvents(contractEvents()).map((event) => event.sucedidoEn);
    expect(hours).toEqual([
      '2026-12-03T15:52:00.000-05:00',
      '2026-12-03T15:53:00.000-05:00',
      '2026-12-03T15:54:00.000-05:00',
      '2026-12-03T15:55:00.000-05:00',
      '2026-12-03T15:56:00.000-05:00',
    ]);
  });

  it('keeps the events in order by instant whatever the order they were given in', () => {
    const forward = buildAttentionBody(snapshotWith(contractEvents()));
    const backward = buildAttentionBody(snapshotWith([...contractEvents()].reverse()));
    expect(backward).toEqual(forward);
  });

  it('sends every registration of the attention, with no registrations the body has no actuation', () => {
    expect(actuationEvents([])).toEqual([]);
    expect(actuationEvents(contractEvents())).toHaveLength(5);
  });
});
