/**
 * The consultation aids of P-06 (HU-08, P06-S07 to P06-S09): the wheel of the shock index and the
 * shock table in every attention, and the classification of the shock by base deficit («Gases
 * arteriales») only in medium or high complexity (RN-08.3, CA-08.1, CA-08.2; proposal to validate).
 * The aids are read-only: they never calculate or change the stage (V-06, CA-08.4). Pure code; the
 * clinical content of each aid is in the presentation of the evaluation.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ComplexityLevel } from './complexity-level';

// En el orden en que se ofrecen en P-06.
export const SHOCK_AIDS = ['shock-index-wheel', 'shock-table', 'base-deficit'] as const;

export type ShockAid = (typeof SHOCK_AIDS)[number];

export const isShockAid = (value: unknown): value is ShockAid =>
  SHOCK_AIDS.some((aid) => aid === value);

// La tabla de déficit de base solo existe en el carril de mediana o alta complejidad.
const MEDIUM_HIGH_ONLY: readonly ShockAid[] = ['base-deficit'];

export const aidsForLevel = (level: ComplexityLevel): readonly ShockAid[] =>
  SHOCK_AIDS.filter((aid) => level === 'MEDIUM_HIGH' || !MEDIUM_HIGH_ONLY.includes(aid));
