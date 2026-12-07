/**
 * What the box «Probabilidad de muerte» says for each factor (HU-09), as pure code so a test reads
 * it without rendering anything. A factor is `present` when the engine highlights it, `none` when
 * the app has its field and the engine does not highlight it, and `no-field` when the app has no
 * field for it. A `no-field` factor is never `present` (CA-09.5, V-12).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { DeathFactor, DeathFactorId } from '../../../atencion';
import { DEATH_FACTOR_LABELS, DEATH_FACTORS_TEXTS } from './death-factors-texts';

export type DeathFactorStatus = 'present' | 'none' | 'no-field';

export type DeathFactorLine = {
  readonly id: DeathFactorId;
  readonly label: string;
  readonly status: DeathFactorStatus;
  // Texto visible junto al icono (el resaltado no depende solo del color); nulo si no hay.
  readonly badge: string | null;
  // Lo que anuncia el lector de pantalla: «<factor>: presente».
  readonly accessibilityLabel: string;
};

export const statusOf = (factor: DeathFactor): DeathFactorStatus => {
  if (!factor.hasField) {
    return 'no-field';
  }
  return factor.highlighted ? 'present' : 'none';
};

export const deathFactorLinesOf = (factors: readonly DeathFactor[]): readonly DeathFactorLine[] =>
  factors.map((factor): DeathFactorLine => {
    const status = statusOf(factor);
    const label = DEATH_FACTOR_LABELS[factor.id];
    switch (status) {
      case 'present':
        return {
          id: factor.id,
          label,
          status,
          badge: DEATH_FACTORS_TEXTS.present,
          accessibilityLabel: `${label}: ${DEATH_FACTORS_TEXTS.presentA11y}`,
        };
      case 'no-field':
        return {
          id: factor.id,
          label,
          status,
          badge: DEATH_FACTORS_TEXTS.noField,
          accessibilityLabel: `${label}: ${DEATH_FACTORS_TEXTS.noFieldA11y}`,
        };
      default:
        return {
          id: factor.id,
          label,
          status,
          badge: null,
          accessibilityLabel: `${label}: ${DEATH_FACTORS_TEXTS.absentA11y}`,
        };
    }
  });

export const presentCountOf = (lines: readonly DeathFactorLine[]): number =>
  lines.filter((line) => line.status === 'present').length;

export const summaryOf = (lines: readonly DeathFactorLine[]): string => {
  const count = presentCountOf(lines);
  return count === 0 ? DEATH_FACTORS_TEXTS.none : DEATH_FACTORS_TEXTS.count(count);
};
