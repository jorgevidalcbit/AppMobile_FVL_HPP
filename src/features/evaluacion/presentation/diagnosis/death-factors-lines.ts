/**
 * What the notice «Probabilidad de muerte» says for each factor (HUHPP_007), as pure code so a
 * test reads it without rendering anything. The factors are reference information: none is marked
 * or inferred (V-53), so a line is only its label.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { DeathFactor, DeathFactorId } from '../../../atencion';
import { DEATH_FACTOR_LABELS } from './death-factors-texts';

export type DeathFactorLine = {
  readonly id: DeathFactorId;
  readonly label: string;
};

export const deathFactorLinesOf = (factors: readonly DeathFactor[]): readonly DeathFactorLine[] =>
  factors.map((factor): DeathFactorLine => ({
    id: factor.id,
    label: DEATH_FACTOR_LABELS[factor.id],
  }));
