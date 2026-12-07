/**
 * When the header uses its compact mode (CA-E06.7): with enlarged text or a short screen it shows
 * one line (level, stage and stopwatch) and leaves the rest behind «Ver más», so it never covers
 * the fields below nor forces the user to scroll.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

// Escala de texto del sistema por encima de la cual se compacta.
export const COMPACT_FONT_SCALE = 1.3;
// Alto de pantalla, en dp, por debajo del cual se compacta.
export const COMPACT_HEIGHT_DP = 640;

export type ScreenMetrics = {
  readonly fontScale: number;
  readonly height: number;
};

export const isCompactHeader = ({ fontScale, height }: ScreenMetrics): boolean =>
  fontScale > COMPACT_FONT_SCALE || height < COMPACT_HEIGHT_DP;
