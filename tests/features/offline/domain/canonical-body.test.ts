/**
 * Tests for the canonical body: the shared contract fixture must serialize and
 * hash exactly as the backend does, and the local attention must rebuild the
 * body the contract describes.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import {
  buildAttentionBody,
  canonicalDate,
  fingerprintOf,
  normalizeAttentionBody,
  serializeCanonical,
  sortedJson,
  syncRequestBody,
  toIsoWithOffset,
  upgradeLegacyBody,
  type AttentionBody,
  type AttentionSnapshot,
} from '../../../../src/features/offline/domain/canonical-body';
import {
  contractCase,
  hashedBodyOf,
  loadContract,
  nodeSha256,
  startOf,
} from '../../../support/hpp-contract';

describe('shared contract fixture', () => {
  it('has a canonical text and fingerprint for at least two cases', () => {
    expect(loadContract().canonicos.length).toBeGreaterThanOrEqual(2);
  });

  it.each(loadContract().canonicos.map((item) => [item.caso, item] as const))(
    'serializes and hashes %s exactly like the server',
    async (_name, item) => {
      const body = hashedBodyOf(contractCase(item.caso).peticion);
      expect(serializeCanonical(body)).toBe(item.canonico);
      expect(await fingerprintOf(body, nodeSha256)).toBe(item.huella);
    },
  );
});

const snapshot: AttentionSnapshot = {
  attentionId: 'a0000001-0000-4000-8000-000000000001',
  visitId: 'b0000001-0000-4000-8000-000000000001',
  openedAt: Date.UTC(2026, 11, 3, 20, 42, 10, 123),
  openedOffsetMin: -300,
  closedAt: null,
  closedOffsetMin: null,
  currentStep: 'P01',
  states: [
    {
      id: 'c0000001-0000-4000-8000-000000000001',
      ord: 1,
      state: 'OPEN',
      occurredAt: Date.UTC(2026, 11, 3, 20, 42, 10, 123),
      offsetMin: -300,
      reason: null,
      continuesAttention: null,
    },
  ],
  startEvents: [
    {
      eventId: 'd0000001-0000-4000-8000-000000000001',
      occurredAt: Date.UTC(2026, 11, 3, 20, 42, 10, 123),
      offsetMin: -300,
      parameterVersionId: null,
      contentVersionId: null,
      correctsEventId: null,
      correctionReason: null,
      complexity: 'LOW',
      birthDate: null,
      weightTenthsKg: null,
    },
  ],
  measurementEvents: [],
  activationEvents: [],
  contactEvents: [],
  treatmentEvents: [],
  auditEntries: [],
};

describe('buildAttentionBody', () => {
  it('rebuilds the body of the contract from the local attention', () => {
    const expected = hashedBodyOf(contractCase('crear_201').peticion);
    expect(buildAttentionBody(snapshot)).toEqual(expected);
  });

  it('maps every local visit state and complexity to the contract names', () => {
    const body = buildAttentionBody({
      ...snapshot,
      closedAt: Date.UTC(2026, 11, 3, 21, 10, 0, 0),
      closedOffsetMin: -300,
      states: (['OPEN', 'PAUSED', 'RESUMED', 'CLOSED'] as const).map((state, index) => ({
        ...snapshot.states[0]!,
        id: `c000000${index + 1}-0000-4000-8000-000000000001`,
        ord: index + 1,
        state,
      })),
      startEvents: [{ ...snapshot.startEvents[0]!, complexity: 'MEDIUM_HIGH' }],
    });
    expect(body.atencion.estados.map((state) => state.estado)).toEqual([
      'ABIERTA',
      'PAUSADA',
      'REANUDADA',
      'CERRADA',
    ]);
    expect(startOf(body.atencion.eventos[0]).complejidad).toBe('MEDIANA_ALTA');
    expect(body.atencion.cerradoEn).toBe('2026-12-03T16:10:00.000-05:00');
  });

  it('keeps the closing date empty when either part is missing', () => {
    expect(
      buildAttentionBody({ ...snapshot, closedAt: 5, closedOffsetMin: null }).atencion.cerradoEn,
    ).toBeNull();
  });
});

const SAVED_AT = Date.UTC(2026, 11, 3, 20, 43, 30, 456);

// El mismo estado que describe el caso `datos_basicos_200` del contrato: el original más una corrección.
const withPatientData: AttentionSnapshot = {
  ...snapshot,
  currentStep: 'P03',
  startEvents: [
    ...snapshot.startEvents,
    {
      eventId: 'd0000002-0000-4000-8000-000000000002',
      occurredAt: SAVED_AT,
      offsetMin: -300,
      parameterVersionId: null,
      contentVersionId: null,
      correctsEventId: 'd0000001-0000-4000-8000-000000000001',
      correctionReason: 'DATOS_INICIALES',
      complexity: 'LOW',
      birthDate: '1994-03-07',
      weightTenthsKg: 655,
    },
  ],
  auditEntries: [
    {
      auditId: 'a1000001-0000-4000-8000-000000000001',
      eventId: 'd0000002-0000-4000-8000-000000000002',
      field: 'BIRTH_DATE',
      previousValue: null,
      newValue: '1994-03-07',
      occurredAt: SAVED_AT,
      offsetMin: -300,
    },
    {
      auditId: 'a1000002-0000-4000-8000-000000000002',
      eventId: 'd0000002-0000-4000-8000-000000000002',
      field: 'WEIGHT_KG',
      previousValue: null,
      newValue: '65.5',
      occurredAt: SAVED_AT,
      offsetMin: -300,
    },
  ],
};

describe('patient data in the body (HU-02)', () => {
  it('rebuilds the body of the contract case with the date of birth, the weight and the audit', () => {
    expect(buildAttentionBody(withPatientData)).toEqual(
      hashedBodyOf(contractCase('datos_basicos_200').peticion),
    );
  });

  it('carries empty date and weight, and no audit, for an attention without patient data', () => {
    const body = buildAttentionBody(snapshot);
    expect(startOf(body.atencion.eventos[0])).toEqual({
      complejidad: 'BAJA',
      nacimientoFecha: null,
      pesoKg: null,
    });
    expect(body.atencion.auditoria).toEqual([]);
  });

  it('writes the weight as a JSON number in kg: tenths of kg divided by ten', () => {
    const weights = [300, 301, 655, 1000, 2000, 5000].map((tenths) => {
      const body = buildAttentionBody({
        ...withPatientData,
        startEvents: [
          withPatientData.startEvents[0]!,
          { ...withPatientData.startEvents[1]!, weightTenthsKg: tenths },
        ],
      });
      return startOf(body.atencion.eventos[1]).pesoKg;
    });
    expect(weights).toEqual([30, 30.1, 65.5, 100, 200, 500]);
  });

  it('keeps a cleared weight as null and its audit entry with an empty new value', () => {
    const body = buildAttentionBody({
      ...withPatientData,
      startEvents: [
        withPatientData.startEvents[0]!,
        { ...withPatientData.startEvents[1]!, weightTenthsKg: null },
      ],
      auditEntries: [
        { ...withPatientData.auditEntries[1]!, previousValue: '65.5', newValue: null },
      ],
    });
    expect(startOf(body.atencion.eventos[1]).pesoKg).toBeNull();
    expect(body.atencion.auditoria[0]).toMatchObject({
      campo: 'PESO_KG',
      valorAnterior: '65.5',
      valorNuevo: null,
    });
  });

  it('sorts the audit by instant and then by id, and writes its dates with the offset', () => {
    const [first, second] = withPatientData.auditEntries as [
      AttentionSnapshot['auditEntries'][number],
      AttentionSnapshot['auditEntries'][number],
    ];
    const body = buildAttentionBody({
      ...withPatientData,
      auditEntries: [
        second,
        { ...first, auditId: 'a0000000-0000-4000-8000-000000000009', occurredAt: SAVED_AT - 1_000 },
        first,
      ],
    });
    expect(body.atencion.auditoria.map((item) => item.id)).toEqual([
      'a0000000-0000-4000-8000-000000000009',
      'a1000001-0000-4000-8000-000000000001',
      'a1000002-0000-4000-8000-000000000002',
    ]);
    expect(body.atencion.auditoria[1]?.ocurridoEn).toBe('2026-12-03T15:43:30.456-05:00');
  });

  it('does not put the actor in the body: the server takes it from the token', () => {
    expect(JSON.stringify(buildAttentionBody(withPatientData))).not.toMatch(
      /usuario|userId|user-/i,
    );
  });
});

describe('upgradeLegacyBody', () => {
  const legacy = {
    atencion: {
      ...buildAttentionBody(snapshot).atencion,
      eventos: [
        {
          ...buildAttentionBody(snapshot).atencion.eventos[0]!,
          inicio: { complejidad: 'BAJA' as const },
        },
      ],
      auditoria: undefined,
    },
  } as unknown as AttentionBody;

  it('completes a body left in the queue by the previous version with empty data and audit', () => {
    const upgraded = upgradeLegacyBody(legacy);
    expect(startOf(upgraded.atencion.eventos[0])).toEqual({
      complejidad: 'BAJA',
      nacimientoFecha: null,
      pesoKg: null,
    });
    expect(upgraded.atencion.auditoria).toEqual([]);
  });

  it('leaves a complete body as it is', () => {
    const body = buildAttentionBody(withPatientData);
    expect(upgradeLegacyBody(body)).toEqual(body);
  });

  it('gives the same canonical text as building the body again (so the fingerprint is stable)', () => {
    expect(serializeCanonical(upgradeLegacyBody(legacy))).toBe(
      serializeCanonical(buildAttentionBody(snapshot)),
    );
  });
});

describe('dates', () => {
  it('writes the local time with the offset of the phone and three decimals', () => {
    expect(toIsoWithOffset(Date.UTC(2026, 11, 3, 20, 42, 10, 123), -300)).toBe(
      '2026-12-03T15:42:10.123-05:00',
    );
    expect(toIsoWithOffset(Date.UTC(2026, 0, 1, 0, 0, 0, 5), 0)).toBe(
      '2026-01-01T00:00:00.005+00:00',
    );
    expect(toIsoWithOffset(Date.UTC(2026, 5, 30, 23, 30, 0, 0), 330)).toBe(
      '2026-07-01T05:00:00.000+05:30',
    );
  });

  it('turns Z into +00:00 and pads the decimals', () => {
    expect(canonicalDate('2026-12-03T15:42:10Z')).toBe('2026-12-03T15:42:10.000+00:00');
    expect(canonicalDate('2026-12-03T15:42:10.5-05:00')).toBe('2026-12-03T15:42:10.500-05:00');
  });

  it('rejects a date without offset', () => {
    expect(() => canonicalDate('2026-12-03T15:42:10.123')).toThrow(TypeError);
  });
});

describe('canonical text', () => {
  it('sorts the keys of every object and leaves no spaces', () => {
    expect(sortedJson({ b: 1, a: { d: [2, { z: null, y: true }], c: 'x' } })).toBe(
      '{"a":{"c":"x","d":[2,{"y":true,"z":null}]},"b":1}',
    );
  });

  it('skips undefined values like JSON does', () => {
    expect(sortedJson({ a: undefined, b: 1 })).toBe('{"b":1}');
  });

  it('sorts states by order and events by instant and then by id', () => {
    const body = buildAttentionBody(snapshot);
    const [state] = body.atencion.estados;
    const [event] = body.atencion.eventos;
    const shuffled = normalizeAttentionBody({
      atencion: {
        ...body.atencion,
        estados: [{ ...state!, id: 'x', orden: 2 }, state!],
        eventos: [
          { ...event!, id: 'b' },
          { ...event!, id: 'a' },
          { ...event!, id: 'c', sucedidoEn: '2026-12-03T15:00:00.000-05:00' },
        ],
      },
    });
    expect(shuffled.atencion.estados.map((item) => item.orden)).toEqual([1, 2]);
    expect(shuffled.atencion.eventos.map((item) => item.id)).toEqual(['c', 'a', 'b']);
  });

  it('keeps versionBase out of the hashed text and in the request', () => {
    const body = buildAttentionBody(snapshot);
    expect(serializeCanonical(body)).not.toContain('versionBase');
    expect(syncRequestBody(body, 'AAAAAAAAAAE=')).toEqual({
      versionBase: 'AAAAAAAAAAE=',
      atencion: body.atencion,
    });
    expect(syncRequestBody(body, null).versionBase).toBeNull();
  });
});
