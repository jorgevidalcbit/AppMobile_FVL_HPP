/**
 * The seven factors of the notice «Probabilidad de muerte» (HU-09, HUHPP_007) in the order of the
 * flowchart. They are reference information for the user once the HPP is confirmed: the app does not
 * calculate, mark or infer any of them, and gives no percentage or number (V-53). Pure code.
 *
 * @author Jorge Vidal Orozco
 * @version 2.0.0
 */

// En el orden de la caja del flujograma (RN-09.1).
export const DEATH_FACTOR_IDS = [
  'third-stage',
  'hemoglobin',
  'shock-index',
  'base-deficit',
  'management-delay',
  'major-surgery',
  'fibrinogen',
] as const;

export type DeathFactorId = (typeof DEATH_FACTOR_IDS)[number];

export type DeathFactor = {
  readonly id: DeathFactorId;
};

export const readDeathFactors = (): readonly DeathFactor[] =>
  DEATH_FACTOR_IDS.map((id): DeathFactor => ({ id }));
