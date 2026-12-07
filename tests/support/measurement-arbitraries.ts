/**
 * Generators (fast-check) of evaluations for the property tests of HU-03: any complete draft the
 * domain admits, within the absolute ceilings, with the optional fields present or empty; and, for
 * HU-04, evaluations whose values sit at the thresholds of the diagnosis.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import fc from 'fast-check';

import {
  BLEEDING_METHODS,
  BLEEDING_TIMES,
  CAPILLARY_REFILLS,
  CONSCIOUSNESS_LEVELS,
  EMPTY_DRAFT,
  HEMOGLOBIN_STATES,
  SKIN_COLORS,
  type CompleteDraft,
} from '../../src/features/atencion/domain';

const optional = <T>(values: readonly T[]): fc.Arbitrary<T | null> =>
  fc.constantFrom<(T | null)[]>(null, ...values);

// La diastólica siempre es menor que la sistólica y mayor que cero (VAL-05 y el techo del servidor).
export const completeDraftArbitrary: fc.Arbitrary<CompleteDraft> = fc
  .record({
    bleedingMl: fc.integer({ min: 0, max: 10_000 }),
    method: optional(BLEEDING_METHODS),
    bleedingTime: fc.constantFrom(...BLEEDING_TIMES),
    abnormalUterineTone: fc.constantFrom(null, true, false),
    systolic: fc.integer({ min: 2, max: 300 }),
    heartRate: fc.integer({ min: 1, max: 300 }),
    temperatureTenthsC: fc.option(fc.integer({ min: 250, max: 450 }), { nil: null }),
    consciousness: optional(CONSCIOUSNESS_LEVELS),
    skinColor: optional(SKIN_COLORS),
    capillaryRefill: optional(CAPILLARY_REFILLS),
    hemoglobinState: optional(HEMOGLOBIN_STATES),
    hemoglobinTenthsGdl: fc.option(fc.integer({ min: 10, max: 300 }), { nil: null }),
    collapseOrCoagulopathy: fc.constantFrom(null, true, false),
    diastolicShare: fc.double({ min: 0, max: 0.99, noNaN: true }),
  })
  .map(({ diastolicShare, ...rest }) => ({
    ...rest,
    diastolic: Math.max(1, Math.min(rest.systolic - 1, Math.floor(rest.systolic * diastolicShare))),
  }));

// Una evaluación con los valores pegados a cada umbral del diagnóstico (300 y 500 mL, TAS 100,
// TAD 60, FC 100 e IC 1) y también cualquiera dentro de rango: los límites son donde se rompe.
const nearOr = (limits: readonly number[], min: number, max: number): fc.Arbitrary<number> =>
  fc.oneof(
    fc.constantFrom(...limits.filter((value) => value >= min && value <= max)),
    fc.integer({ min, max }),
  );

export const thresholdDraftArbitrary: fc.Arbitrary<CompleteDraft> = fc
  .record({
    bleedingMl: nearOr([0, 1, 298, 299, 300, 301, 498, 499, 500, 501], 0, 3_000),
    bleedingTime: fc.constantFrom(...BLEEDING_TIMES),
    abnormalUterineTone: fc.constantFrom(null, true, false),
    systolic: nearOr([61, 98, 99, 100, 101, 200], 61, 260),
    diastolicNear: nearOr([58, 59, 60, 61], 20, 120),
    heartRate: nearOr([98, 99, 100, 101, 199, 200], 30, 220),
  })
  .map(({ diastolicNear, ...rest }) => ({
    ...EMPTY_DRAFT,
    method: null,
    temperatureTenthsC: null,
    consciousness: null,
    skinColor: null,
    capillaryRefill: null,
    hemoglobinState: null,
    hemoglobinTenthsGdl: null,
    collapseOrCoagulopathy: null,
    ...rest,
    diastolic: Math.min(diastolicNear, rest.systolic - 1),
  }));

// Una evaluación sin ningún signo anormal (110/70, FC 80, tono normal) y con menos de 500 mL: la
// mayoría de las evaluaciones con valores en los umbrales confirman por B, y así también salen
// secuencias que no confirman.
export const calmDraftArbitrary: fc.Arbitrary<CompleteDraft> = fc
  .record({
    bleedingMl: nearOr([0, 100, 299, 300, 499], 0, 499),
    bleedingTime: fc.constantFrom(...BLEEDING_TIMES),
  })
  .map((rest) => ({
    ...EMPTY_DRAFT,
    method: null,
    temperatureTenthsC: null,
    consciousness: null,
    skinColor: null,
    capillaryRefill: null,
    hemoglobinState: null,
    hemoglobinTenthsGdl: null,
    collapseOrCoagulopathy: null,
    abnormalUterineTone: false,
    systolic: 110,
    diastolic: 70,
    heartRate: 80,
    ...rest,
  }));
