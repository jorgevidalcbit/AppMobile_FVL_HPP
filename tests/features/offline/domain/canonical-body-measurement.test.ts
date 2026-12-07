/**
 * Tests for the measurements in the canonical body (contract v3, HU-03): the local evaluation is
 * rebuilt as the body that the shared contract describes, the options map one to one to the
 * contract's, numbers are written as the server writes them, and events keep their order.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  BLEEDING_METHODS,
  BLEEDING_TIMES,
  CAPILLARY_REFILLS,
  CONSCIOUSNESS_LEVELS,
  HEMOGLOBIN_STATES,
  SKIN_COLORS,
  type MeasurementEvent,
} from '../../../../src/features/atencion/domain';
import { snapshotOfRecords } from '../../../../src/features/atencion/infrastructure/attention-change';
import {
  BODY_BLEEDING_METHODS,
  BODY_BLEEDING_TIMES,
  BODY_CAPILLARY_REFILL,
  BODY_CONSCIOUSNESS,
  BODY_HEMOGLOBIN_STATES,
  BODY_PERFUSION,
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
  measurementOf,
  nodeSha256,
  startOf,
} from '../../../support/hpp-contract';
import {
  completeDraft,
  measurementFor,
  minimalDraft,
  RULES_VERSION,
} from '../../../support/measurement-fixtures';

const OPENED_AT = Date.UTC(2026, 11, 3, 20, 42, 10, 123);
const CLOSED_AT = Date.UTC(2026, 11, 3, 21, 10, 0, 0);
// 15:50 en Colombia: el instante de las mediciones de los casos del contrato.
const MEASURED_AT = Date.UTC(2026, 11, 3, 20, 50, 0, 0);

// La atención de los casos `medicion_200` y `medicion_minima_200`: una atención cerrada con su
// evento de inicio y una medición.
const snapshotWith = (events: readonly MeasurementEvent[]): AttentionSnapshot =>
  snapshotOfRecords({
    attention: {
      attentionId: 'a0000001-0000-4000-8000-000000000001',
      visitId: 'b0000001-0000-4000-8000-000000000001',
      userId: 'user-1',
      openedAt: OPENED_AT,
      openedOffsetMin: -300,
      closedAt: CLOSED_AT,
      closedOffsetMin: -300,
      visitState: 'CLOSED',
      currentStep: 'P05',
      localRevision: 3,
      syncedRevision: 0,
      serverVersion: null,
      conflict: null,
    },
    stateChanges: [
      {
        id: 'c0000001-0000-4000-8000-000000000001',
        attentionId: 'a0000001-0000-4000-8000-000000000001',
        ord: 1,
        state: 'OPEN',
        occurredAt: OPENED_AT,
        offsetMin: -300,
        userId: 'user-1',
        reason: null,
        continuesAttention: null,
      },
      {
        id: 'e0000001-0000-4000-8000-000000000001',
        attentionId: 'a0000001-0000-4000-8000-000000000001',
        ord: 2,
        state: 'CLOSED',
        occurredAt: CLOSED_AT,
        offsetMin: -300,
        userId: 'user-1',
        reason: null,
        continuesAttention: null,
      },
    ],
    startEvents: [
      {
        eventId: 'd0000001-0000-4000-8000-000000000001',
        attentionId: 'a0000001-0000-4000-8000-000000000001',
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
    measurementEvents: events,
    activationEvents: [],
    contactEvents: [],
    treatmentEvents: [],
  });

const eventAt = (id: string, draft: ReturnType<typeof completeDraft>): MeasurementEvent => ({
  ...measurementFor({ draft, occurredAt: MEASURED_AT }),
  eventId: id,
});

describe('a local evaluation rebuilds the body of the shared contract', () => {
  it.each([
    ['medicion_200', 'd0000003-0000-4000-8000-000000000003', completeDraft()],
    ['medicion_minima_200', 'd0000004-0000-4000-8000-000000000004', minimalDraft()],
  ])('%s', async (caseId, eventId, draft) => {
    const built = buildAttentionBody(snapshotWith([eventAt(eventId, draft)]));
    const wire = normalizeAttentionBody(hashedBodyOf(contractCase(caseId).peticion));
    expect(built).toEqual(wire);
    const expected = loadContract().canonicos.find((item) => item.caso === caseId);
    expect(serializeCanonical(built)).toBe(expected?.canonico);
    expect(await fingerprintOf(built, nodeSha256)).toBe(expected?.huella);
  });

  it('carries the rules version and nothing that is recomputed', () => {
    const body = buildAttentionBody(
      snapshotWith([eventAt('d0000003-0000-4000-8000-000000000003', completeDraft())]),
    );
    const detail = measurementOf(body.atencion.eventos[1]);
    expect(detail.versionReglas).toBe(RULES_VERSION);
    expect(Object.keys(detail).sort()).toEqual(
      [
        'sangradoMl',
        'metodo',
        'tiempoSangrado',
        'tonoAnormal',
        'tas',
        'tad',
        'fc',
        'temperaturaC',
        'sensorio',
        'perfusion',
        'llenadoCapilar',
        'hemoglobinaEstado',
        'hemoglobinaGdl',
        'colapsoCoagulopatia',
        'versionReglas',
      ].sort(),
    );
  });

  it('keeps the start event as v2 wrote it: same shape, same text', () => {
    const body = buildAttentionBody(snapshotWith([]));
    expect(body.atencion.eventos).toHaveLength(1);
    expect(Object.keys(body.atencion.eventos[0] ?? {}).sort()).toEqual(
      [
        'id',
        'clase',
        'sucedidoEn',
        'parametroVersionId',
        'contenidoVersionId',
        'corrigeEventoId',
        'motivoCorreccion',
        'inicio',
      ].sort(),
    );
    expect(startOf(body.atencion.eventos[0]).complejidad).toBe('BAJA');
  });
});

describe('the options map one to one to the contract', () => {
  const wireOf = (draft: ReturnType<typeof completeDraft>) =>
    measurementOf(
      buildAttentionBody(snapshotWith([eventAt('d0000009-0000-4000-8000-000000000009', draft)]))
        .atencion.eventos[1],
    );

  it.each([
    ['metodo', 'method', BLEEDING_METHODS, BODY_BLEEDING_METHODS],
    ['tiempoSangrado', 'bleedingTime', BLEEDING_TIMES, BODY_BLEEDING_TIMES],
    ['sensorio', 'consciousness', CONSCIOUSNESS_LEVELS, BODY_CONSCIOUSNESS],
    ['perfusion', 'skinColor', SKIN_COLORS, BODY_PERFUSION],
    ['llenadoCapilar', 'capillaryRefill', CAPILLARY_REFILLS, BODY_CAPILLARY_REFILL],
  ] as const)('%s', (wireKey, field, localOptions, wireOptions) => {
    const mapped = localOptions.map(
      (option) => wireOf(completeDraft({ [field]: option } as never))[wireKey],
    );
    expect(new Set(mapped).size).toBe(localOptions.length);
    expect([...mapped].sort()).toEqual([...wireOptions].sort());
  });

  it('hemoglobinaEstado', () => {
    const mapped = HEMOGLOBIN_STATES.map(
      (state) =>
        wireOf(completeDraft({ hemoglobinState: state, hemoglobinTenthsGdl: null }))
          .hemoglobinaEstado,
    );
    expect([...mapped].sort()).toEqual([...BODY_HEMOGLOBIN_STATES].sort());
  });

  it('turns an empty option into null, never into a default', () => {
    const wire = wireOf(minimalDraft());
    expect(wire.metodo).toBeNull();
    expect(wire.sensorio).toBeNull();
    expect(wire.perfusion).toBeNull();
    expect(wire.llenadoCapilar).toBeNull();
    expect(wire.hemoglobinaEstado).toBeNull();
    expect(wire.tonoAnormal).toBeNull();
    expect(wire.colapsoCoagulopatia).toBeNull();
  });
});

describe('numbers are written as the server writes them', () => {
  const textFor = (draft: ReturnType<typeof completeDraft>): string =>
    serializeCanonical(
      buildAttentionBody(snapshotWith([eventAt('d0000009-0000-4000-8000-000000000009', draft)])),
    );

  it('writes 36.5 and 37, never 37.0', () => {
    expect(textFor(completeDraft({ temperatureTenthsC: 365 }))).toContain('"temperaturaC":36.5,');
    expect(textFor(completeDraft({ temperatureTenthsC: 370 }))).toContain('"temperaturaC":37,');
    expect(textFor(completeDraft({ hemoglobinTenthsGdl: 120 }))).toContain('"hemoglobinaGdl":12,');
    expect(textFor(completeDraft({ hemoglobinTenthsGdl: 95 }))).toContain('"hemoglobinaGdl":9.5,');
  });

  it('writes each tenth of the temperature range as the decimal that was typed', () => {
    for (let tenths = 250; tenths <= 450; tenths += 1) {
      const text = textFor(completeDraft({ temperatureTenthsC: tenths }));
      const typed =
        tenths % 10 === 0
          ? (tenths / 10).toString()
          : `${Math.floor(tenths / 10).toString()}.${(tenths % 10).toString()}`;
      expect(text).toContain(`"temperaturaC":${typed},`);
    }
  });

  it('writes whole numbers for the volume, the pressures and the heart rate', () => {
    const text = textFor(
      completeDraft({ bleedingMl: 1250, systolic: 120, diastolic: 80, heartRate: 95 }),
    );
    expect(text).toContain('"sangradoMl":1250,');
    expect(text).toContain('"tas":120,');
    expect(text).toContain('"tad":80,');
    expect(text).toContain('"fc":95,');
  });
});

describe('order of the events in the body', () => {
  it('sorts the start event and the measurements by instant and then by id', () => {
    const early = {
      ...eventAt('d0000005-0000-4000-8000-000000000005', completeDraft()),
      occurredAt: MEASURED_AT - 60_000,
    };
    const late = eventAt('d0000006-0000-4000-8000-000000000006', completeDraft());
    const tie = eventAt('d0000002-0000-4000-8000-000000000002', completeDraft());
    const body = buildAttentionBody(snapshotWith([late, tie, early]));
    expect(body.atencion.eventos.map((event) => event.id)).toEqual([
      'd0000001-0000-4000-8000-000000000001',
      'd0000005-0000-4000-8000-000000000005',
      'd0000002-0000-4000-8000-000000000002',
      'd0000006-0000-4000-8000-000000000006',
    ]);
  });

  it('gives the same fingerprint whatever the order the measurements were saved in', async () => {
    const first = eventAt('d0000005-0000-4000-8000-000000000005', completeDraft());
    const second = {
      ...eventAt('d0000006-0000-4000-8000-000000000006', completeDraft({ bleedingMl: 900 })),
      occurredAt: MEASURED_AT + 60_000,
    };
    const forward = await fingerprintOf(
      buildAttentionBody(snapshotWith([first, second])),
      nodeSha256,
    );
    const backward = await fingerprintOf(
      buildAttentionBody(snapshotWith([second, first])),
      nodeSha256,
    );
    expect(forward).toBe(backward);
  });

  it('changes the fingerprint when one number of a measurement changes', async () => {
    const base = eventAt('d0000005-0000-4000-8000-000000000005', completeDraft());
    const changed = eventAt(
      'd0000005-0000-4000-8000-000000000005',
      completeDraft({ heartRate: 111 }),
    );
    expect(await fingerprintOf(buildAttentionBody(snapshotWith([base])), nodeSha256)).not.toBe(
      await fingerprintOf(buildAttentionBody(snapshotWith([changed])), nodeSha256),
    );
  });
});
