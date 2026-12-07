/**
 * Closed lists of the clinical evaluation (HU-03): the options of the select fields of P-03. The
 * names are the app's own; the engine and the server each have their own spelling of the same
 * options (`evaluation-engine-data.ts` and the sync contract map them).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

export const BLEEDING_METHODS = ['GRADUATED_BAG', 'COMPRESS_WEIGHT', 'VISUAL_ESTIMATE'] as const;
export type BleedingMethod = (typeof BLEEDING_METHODS)[number];

export const BLEEDING_TIMES = ['LESS_THAN_2H', 'TWO_HOURS_OR_MORE'] as const;
export type BleedingTime = (typeof BLEEDING_TIMES)[number];

export const CONSCIOUSNESS_LEVELS = ['NORMAL', 'AGITATED', 'CONFUSED', 'LETHARGIC'] as const;
export type Consciousness = (typeof CONSCIOUSNESS_LEVELS)[number];

export const SKIN_COLORS = ['NORMAL', 'PALE_SWEATY', 'CYANOTIC'] as const;
export type SkinColor = (typeof SKIN_COLORS)[number];

export const CAPILLARY_REFILLS = ['UP_TO_3S', 'OVER_3S'] as const;
export type CapillaryRefill = (typeof CAPILLARY_REFILLS)[number];

export const HEMOGLOBIN_STATES = ['UNDER_10', 'NOT_AVAILABLE'] as const;
export type HemoglobinState = (typeof HEMOGLOBIN_STATES)[number];

const isOneOf = <T extends string>(list: readonly T[], value: unknown): value is T =>
  list.some((item) => item === value);

export const isBleedingMethod = (value: unknown): value is BleedingMethod =>
  isOneOf(BLEEDING_METHODS, value);
export const isBleedingTime = (value: unknown): value is BleedingTime =>
  isOneOf(BLEEDING_TIMES, value);
export const isConsciousness = (value: unknown): value is Consciousness =>
  isOneOf(CONSCIOUSNESS_LEVELS, value);
export const isSkinColor = (value: unknown): value is SkinColor => isOneOf(SKIN_COLORS, value);
export const isCapillaryRefill = (value: unknown): value is CapillaryRefill =>
  isOneOf(CAPILLARY_REFILLS, value);
export const isHemoglobinState = (value: unknown): value is HemoglobinState =>
  isOneOf(HEMOGLOBIN_STATES, value);
