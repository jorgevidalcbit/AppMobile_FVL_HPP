/**
 * Detection of a manual change of the device clock during an attention (HU-12, CA-12.11). While the
 * app runs, the wall clock and a monotonic clock advance together; when they stop doing so, the
 * wall clock was moved by the difference. Across a restart the monotonic clock is gone, so the only
 * thing left to compare is the last instant the attention was seen: a wall clock that is before it
 * went backwards. A jump forward while the app was closed cannot be told from time that passed, and
 * it is not reported (D12-09). Pure functions; the clocks are read by the caller.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

// Tolerancia para no confundir el ajuste automático de la hora por la red con un cambio manual.
export const CLOCK_TOLERANCE_MS = 5_000;

export type ClockSample = {
  // Hora de pared (`Date.now()`).
  readonly wall: number;
  // Reloj monotónico en milisegundos (`performance.now()`); no cambia si alguien mueve la hora.
  readonly monotonic: number;
};

// Cuánto se movió la hora del teléfono entre dos muestras (positivo: adelantada), o nulo si no se movió.
export const clockShiftBetween = (
  previous: ClockSample,
  current: ClockSample,
  toleranceMs: number = CLOCK_TOLERANCE_MS,
): number | null => {
  const shift = current.wall - previous.wall - (current.monotonic - previous.monotonic);
  return Math.abs(shift) > toleranceMs ? shift : null;
};

// Tras reabrir la app: cuánto retrocedió la hora respecto de la última vez que se vio la atención
// (negativo), o nulo si no retrocedió.
export const backwardShiftSince = (
  lastSeenAt: number | null,
  now: number,
  toleranceMs: number = CLOCK_TOLERANCE_MS,
): number | null => {
  if (lastSeenAt === null) {
    return null;
  }
  const shift = now - lastSeenAt;
  return shift < -toleranceMs ? shift : null;
};

export type ClockChangeSource = 'RUNTIME' | 'REOPEN';

export type ClockChange = {
  readonly attentionId: string;
  readonly detectedAt: number;
  // Milisegundos que se movió la hora; con signo.
  readonly shiftMs: number;
  readonly source: ClockChangeSource;
};
