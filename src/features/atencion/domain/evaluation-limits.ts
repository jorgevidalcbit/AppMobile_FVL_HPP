/**
 * Absolute ceilings of an evaluation (D3-12). Next to the ranges of the capture screen (that only
 * warn, and live in the rules engine), these values BLOCK, because the server would reject them and a
 * confirmed measurement the server refuses would leave the attention stuck. They are the same
 * numbers as `TECHOS_MEDICION` in `Back_FVL_HPP`; a test compares both with the shared fixture
 * (D-CG-28). The Fundación confirms them (flag).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { EvaluationDraft } from './evaluation-draft';

// Cuántas mediciones admite una atención (D3-08); el servidor admite el mismo número.
export const MAX_MEASUREMENTS = 200;
// Largo máximo de la versión del conjunto de reglas que viaja con la medición.
export const MAX_RULES_VERSION_LENGTH = 60;

export const CEILING_FIELDS = [
  'bleedingMl',
  'systolic',
  'diastolic',
  'heartRate',
  'temperatureTenthsC',
  'hemoglobinTenthsGdl',
] as const;
export type CeilingField = (typeof CEILING_FIELDS)[number];

export type Ceiling = {
  // En las unidades guardadas (décimas para temperatura y hemoglobina).
  readonly min: number;
  readonly max: number;
  // Cuánto se divide lo guardado para mostrarlo: 10 para décimas, 1 para enteros.
  readonly scale: 1 | 10;
  readonly unit: 'mL' | 'mmHg' | 'lpm' | '°C' | 'g/dL';
};

export const EVALUATION_CEILINGS: Readonly<Record<CeilingField, Ceiling>> = {
  bleedingMl: { min: 0, max: 10_000, scale: 1, unit: 'mL' },
  systolic: { min: 1, max: 300, scale: 1, unit: 'mmHg' },
  diastolic: { min: 1, max: 300, scale: 1, unit: 'mmHg' },
  heartRate: { min: 1, max: 300, scale: 1, unit: 'lpm' },
  temperatureTenthsC: { min: 250, max: 450, scale: 10, unit: '°C' },
  hemoglobinTenthsGdl: { min: 10, max: 300, scale: 10, unit: 'g/dL' },
};

export type CeilingIssue = {
  readonly field: CeilingField;
  readonly limit: 'min' | 'max';
  // El límite superado en las unidades que ve la persona (45, no 450).
  readonly bound: number;
  readonly unit: Ceiling['unit'];
};

// Campos digitados que superan un techo, en el orden de la pantalla. Un campo vacío no se revisa.
export const ceilingIssuesOf = (draft: EvaluationDraft): readonly CeilingIssue[] => {
  const issues: CeilingIssue[] = [];
  for (const field of CEILING_FIELDS) {
    const value = draft[field];
    if (value === null) {
      continue;
    }
    const ceiling = EVALUATION_CEILINGS[field];
    if (value > ceiling.max) {
      issues.push({ field, limit: 'max', bound: ceiling.max / ceiling.scale, unit: ceiling.unit });
    } else if (value < ceiling.min) {
      issues.push({ field, limit: 'min', bound: ceiling.min / ceiling.scale, unit: ceiling.unit });
    }
  }
  return issues;
};
