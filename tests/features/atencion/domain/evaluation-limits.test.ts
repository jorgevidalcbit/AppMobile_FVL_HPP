/**
 * Tests for the absolute ceilings of an evaluation (D3-12): the numbers are the ones the server
 * enforces, the fields over them block, and a body the server rejects as over the ceiling is also
 * over the ceiling here (D-CG-28).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import {
  ceilingIssuesOf,
  CEILING_FIELDS,
  EMPTY_DRAFT,
  EVALUATION_CEILINGS,
  MAX_MEASUREMENTS,
  MAX_RULES_VERSION_LENGTH,
  type EvaluationDraft,
} from '../../../../src/features/atencion/domain';
import { contractCase } from '../../../support/hpp-contract';
import { completeDraft, minimalDraft } from '../../../support/measurement-fixtures';

describe('the ceilings', () => {
  it('are those of Back_FVL_HPP (TECHOS_MEDICION)', () => {
    expect(EVALUATION_CEILINGS).toEqual({
      bleedingMl: { min: 0, max: 10_000, scale: 1, unit: 'mL' },
      systolic: { min: 1, max: 300, scale: 1, unit: 'mmHg' },
      diastolic: { min: 1, max: 300, scale: 1, unit: 'mmHg' },
      heartRate: { min: 1, max: 300, scale: 1, unit: 'lpm' },
      temperatureTenthsC: { min: 250, max: 450, scale: 10, unit: '°C' },
      hemoglobinTenthsGdl: { min: 10, max: 300, scale: 10, unit: 'g/dL' },
    });
    expect(MAX_MEASUREMENTS).toBe(200);
    expect(MAX_RULES_VERSION_LENGTH).toBe(60);
  });
});

describe('ceilingIssuesOf', () => {
  it('finds nothing in a normal evaluation or in one with only the required fields', () => {
    expect(ceilingIssuesOf(completeDraft())).toEqual([]);
    expect(ceilingIssuesOf(minimalDraft())).toEqual([]);
    expect(ceilingIssuesOf(EMPTY_DRAFT)).toEqual([]);
  });

  it('accepts each ceiling exactly and rejects one step over it', () => {
    expect(ceilingIssuesOf(completeDraft({ bleedingMl: 10_000 }))).toEqual([]);
    expect(ceilingIssuesOf(completeDraft({ bleedingMl: 10_001 }))).toEqual([
      { field: 'bleedingMl', limit: 'max', bound: 10_000, unit: 'mL' },
    ]);
    expect(ceilingIssuesOf(completeDraft({ systolic: 300, diastolic: 299 }))).toEqual([]);
    expect(ceilingIssuesOf(completeDraft({ systolic: 301 }))).toEqual([
      { field: 'systolic', limit: 'max', bound: 300, unit: 'mmHg' },
    ]);
    expect(ceilingIssuesOf(completeDraft({ heartRate: 301 }))).toEqual([
      { field: 'heartRate', limit: 'max', bound: 300, unit: 'lpm' },
    ]);
  });

  it('shows temperature and hemoglobin in their units, not in tenths', () => {
    expect(ceilingIssuesOf(completeDraft({ temperatureTenthsC: 451 }))).toEqual([
      { field: 'temperatureTenthsC', limit: 'max', bound: 45, unit: '°C' },
    ]);
    expect(ceilingIssuesOf(completeDraft({ temperatureTenthsC: 249 }))).toEqual([
      { field: 'temperatureTenthsC', limit: 'min', bound: 25, unit: '°C' },
    ]);
    expect(ceilingIssuesOf(completeDraft({ hemoglobinTenthsGdl: 301 }))).toEqual([
      { field: 'hemoglobinTenthsGdl', limit: 'max', bound: 30, unit: 'g/dL' },
    ]);
    expect(ceilingIssuesOf(completeDraft({ hemoglobinTenthsGdl: 9 }))).toEqual([
      { field: 'hemoglobinTenthsGdl', limit: 'min', bound: 1, unit: 'g/dL' },
    ]);
  });

  it('blocks a zero pressure or heart rate: the server rejects anything below 1', () => {
    expect(ceilingIssuesOf(completeDraft({ systolic: 0 }))).toEqual([
      { field: 'systolic', limit: 'min', bound: 1, unit: 'mmHg' },
    ]);
    expect(ceilingIssuesOf(completeDraft({ diastolic: 0 }))).toEqual([
      { field: 'diastolic', limit: 'min', bound: 1, unit: 'mmHg' },
    ]);
    expect(ceilingIssuesOf(completeDraft({ heartRate: 0 }))).toEqual([
      { field: 'heartRate', limit: 'min', bound: 1, unit: 'lpm' },
    ]);
    // Cero mL sí es un dato válido.
    expect(ceilingIssuesOf(completeDraft({ bleedingMl: 0 }))).toEqual([]);
  });

  it('lists every field over a ceiling in the order of the screen', () => {
    const issues = ceilingIssuesOf(
      completeDraft({ heartRate: 400, bleedingMl: 20_000, temperatureTenthsC: 500 }),
    );
    expect(issues.map((issue) => issue.field)).toEqual([
      'bleedingMl',
      'heartRate',
      'temperatureTenthsC',
    ]);
  });
});

describe('P32: a field is over a ceiling exactly when it is outside its range', () => {
  const value = (field: (typeof CEILING_FIELDS)[number]): fc.Arbitrary<number> => {
    const { min, max } = EVALUATION_CEILINGS[field];
    return fc.integer({ min: Math.max(0, min - 5), max: max + 5 });
  };

  it.each(CEILING_FIELDS.map((field) => [field] as const))('for %s', (field) => {
    fc.assert(
      fc.property(value(field), (typed) => {
        const draft: EvaluationDraft = { ...EMPTY_DRAFT, [field]: typed };
        const { min, max } = EVALUATION_CEILINGS[field];
        const expected = typed < min || typed > max ? 1 : 0;
        expect(ceilingIssuesOf(draft)).toHaveLength(expected);
      }),
    );
  });
});

describe('parity with the shared contract fixture', () => {
  type WireMeasurement = {
    readonly sangradoMl: number;
    readonly tas: number;
    readonly tad: number;
    readonly fc: number;
    readonly temperaturaC: number | null;
    readonly hemoglobinaGdl: number | null;
  };

  const measurementOf = (caseId: string): WireMeasurement => {
    const body = contractCase(caseId).peticion.cuerpo as {
      atencion: { eventos: { clase: string; medicion?: WireMeasurement }[] };
    };
    const found = body.atencion.eventos.find((event) => event.clase === 'HPP_MEDICION');
    if (!found?.medicion) {
      throw new Error(`The case ${caseId} has no measurement`);
    }
    return found.medicion;
  };

  const draftOfWire = (wire: WireMeasurement): EvaluationDraft => ({
    ...EMPTY_DRAFT,
    bleedingMl: wire.sangradoMl,
    systolic: wire.tas,
    diastolic: wire.tad,
    heartRate: wire.fc,
    temperatureTenthsC: wire.temperaturaC === null ? null : Math.round(wire.temperaturaC * 10),
    hemoglobinTenthsGdl: wire.hemoglobinaGdl === null ? null : Math.round(wire.hemoglobinaGdl * 10),
  });

  it.each(['medicion_200', 'medicion_minima_200'])('%s is within every ceiling', (caseId) => {
    expect(ceilingIssuesOf(draftOfWire(measurementOf(caseId)))).toEqual([]);
  });

  it('medicion_techo_400 is over the systolic ceiling here too', () => {
    expect(ceilingIssuesOf(draftOfWire(measurementOf('medicion_techo_400')))).toEqual([
      { field: 'systolic', limit: 'max', bound: 300, unit: 'mmHg' },
    ]);
  });
});
