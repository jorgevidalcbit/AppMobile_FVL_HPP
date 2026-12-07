/**
 * Complexity level of the hospital where the attention happens. The app uses
 * `LOW` / `MEDIUM_HIGH`; the server and the clinical documents use `BAJA` /
 * `MEDIANA_ALTA`. There is no default value: the clinician must choose.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

export const COMPLEXITY_LEVELS = ['LOW', 'MEDIUM_HIGH'] as const;

export type ComplexityLevel = (typeof COMPLEXITY_LEVELS)[number];

export type ServerComplexity = 'BAJA' | 'MEDIANA_ALTA';

export const isComplexityLevel = (value: unknown): value is ComplexityLevel =>
  COMPLEXITY_LEVELS.some((level) => level === value);

export const toServerComplexity = (level: ComplexityLevel): ServerComplexity =>
  level === 'LOW' ? 'BAJA' : 'MEDIANA_ALTA';

export const fromServerComplexity = (value: unknown): ComplexityLevel | null => {
  if (value === 'BAJA') {
    return 'LOW';
  }
  return value === 'MEDIANA_ALTA' ? 'MEDIUM_HIGH' : null;
};
