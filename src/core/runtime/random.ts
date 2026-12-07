/**
 * Random port in [0, 1), used only for the retry jitter (not for secrets).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

export type Random = {
  readonly next: () => number;
};

export const createRandom = (source: () => number = Math.random): Random => ({
  next: source,
});
