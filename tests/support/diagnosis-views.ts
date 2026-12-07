/**
 * Diagnosis results as the clinical flow service gives them, for the render tests of P-05 and the
 * summary of an attention (HU-04). They are plain data: no rules engine is needed to show them, and
 * the texts of the notices are the ones the engine gives for each result.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import type { LoadDiagnosisResult } from '../../src/features/atencion/application/clinical-flow-service';
import {
  DEATH_FACTOR_IDS,
  type DeathFactor,
  type DeathFactorId,
} from '../../src/features/atencion/application/death-factors';
import type { Diagnosis } from '../../src/features/atencion/application/diagnosis';

// Los siete factores de «Probabilidad de muerte»; solo hemoglobina e IC tienen campo (HU-09).
export const deathFactorsOf = (
  highlighted: readonly DeathFactorId[] = [],
): readonly DeathFactor[] =>
  DEATH_FACTOR_IDS.map((id) => ({
    id,
    hasField: id === 'hemoglobin' || id === 'shock-index',
    highlighted: highlighted.includes(id),
  }));

// 04/12/2026 03:30 UTC es 22:30 del 3 de diciembre en Colombia (UTC-5).
export const CONFIRMED_AT = Date.UTC(2026, 11, 4, 3, 30);

export const confirmedDiagnosis = (overrides: Partial<Diagnosis> = {}): Diagnosis => ({
  result: 'CONFIRMED',
  criterion: 'A',
  signs: [],
  confirmedAt: CONFIRMED_AT,
  confirmedOffsetMin: -300,
  notices: [
    {
      id: 'MSG-08',
      text: 'Hemorragia posparto confirmada (A). Determine la severidad.',
      critical: true,
    },
    { id: 'MSG-34', text: 'Comuníquese con el Hospital Padrino.', critical: true },
  ],
  deathFactors: deathFactorsOf(),
  ...overrides,
});

export const confirmedByB = (signs: readonly string[] = ['TAS <100', 'FC >100']): Diagnosis =>
  confirmedDiagnosis({
    criterion: 'B',
    signs,
    notices: [
      {
        id: 'MSG-08',
        text: 'Hemorragia posparto confirmada (B). Determine la severidad.',
        critical: true,
      },
      { id: 'MSG-34', text: 'Comuníquese con el Hospital Padrino.', critical: true },
    ],
  });

export const notMetDiagnosis = (): Diagnosis => ({
  result: 'NOT_MET',
  criterion: null,
  signs: [],
  confirmedAt: null,
  confirmedOffsetMin: null,
  notices: [
    {
      id: 'MSG-09',
      text: 'No cumple con la definición de hemorragia posparto en este momento. Continúe la vigilancia clínica.',
      critical: false,
    },
  ],
  deathFactors: [],
});

export const viewOf = (diagnosis: Diagnosis | null, open = true): LoadDiagnosisResult => ({
  ok: true,
  view: { diagnosis, open },
});
