/**
 * Clock port: current instant (milliseconds UTC) and the device's offset from
 * UTC in minutes at that instant. Clinical timestamps keep both, so the local
 * wall time of the visit can be rebuilt even if the phone changes time zone.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

export type Clock = {
  readonly now: () => number;
  // Minutos al este de UTC (Colombia: -300).
  readonly offsetMinutes: () => number;
};

const systemOffsetMinutes = (instant: number): number =>
  // getTimezoneOffset devuelve minutos al oeste; `0 -` evita el cero negativo en UTC.
  0 - new Date(instant).getTimezoneOffset();

export const createClock = (
  now: () => number = Date.now,
  offsetOf: (instant: number) => number = systemOffsetMinutes,
): Clock => ({
  now,
  offsetMinutes: () => offsetOf(now()),
});
