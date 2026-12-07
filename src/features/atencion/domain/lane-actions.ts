/**
 * Actions of the care lane that depend on the complexity level of the hospital (CA-01.3, CA-01.4;
 * proposal to validate, V-02). A low complexity hospital sees only the lane of its level; a
 * medium or high complexity hospital also sees the tamponade test, the surgical control, the
 * massive transfusion package and the arterial gases aid. Only the menus use this function: the
 * clinical route rules still belong to the rules engine.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ComplexityLevel } from './complexity-level';

// En el orden en que se ofrecen en los menús.
export const LANE_ACTIONS = [
  'severity-aids',
  'arterial-gases',
  'tamponade-test',
  'surgical-control',
  'massive-transfusion-package',
] as const;

export type LaneAction = (typeof LANE_ACTIONS)[number];

// Acciones que solo existen en el carril de mediana o alta complejidad.
const MEDIUM_HIGH_ONLY: readonly LaneAction[] = [
  'arterial-gases',
  'tamponade-test',
  'surgical-control',
  'massive-transfusion-package',
];

const isVisibleFor = (action: LaneAction, level: ComplexityLevel): boolean =>
  level === 'MEDIUM_HIGH' || !MEDIUM_HIGH_ONLY.includes(action);

export const actionsForLevel = (level: ComplexityLevel): readonly LaneAction[] =>
  LANE_ACTIONS.filter((action) => isVisibleFor(action, level));
