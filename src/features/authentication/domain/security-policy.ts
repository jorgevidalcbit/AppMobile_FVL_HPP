/**
 * Security policy of the local access. These values belong to FVL; this is
 * the only file to change when they are defined or updated.
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

import type { SimplePinPattern } from './pin-rules';

export type SecurityPolicy = {
  // Intentos fallidos sin bloqueo; el siguiente fallo bloquea el PIN de forma temporal.
  readonly maxPinAttempts: number;
  // Duración del bloqueo desde el primer fallo que lo activa; el último valor es el tope.
  readonly pinLockStepsMs: readonly number[];
  readonly pinValidityDays: number | null;
  readonly simplePinPatterns: readonly SimplePinPattern[] | null;
  readonly offlineMaxDays: number | null;
  readonly lockAfterBackgroundMs: number | null;
};

// PENDIENTE de FVL (valores provisionales de BR-ACC-04): 5 fallos sin bloqueo; desde el quinto el PIN se
// bloquea de forma temporal y creciente. El bloqueo nunca borra datos clínicos ni la sesión.
export const MAX_PIN_ATTEMPTS = 5;

// 5.º fallo: 30 s · 6.º: 1 min · 7.º: 5 min · 8.º: 15 min · 9.º en adelante: 30 min (tope).
export const PIN_LOCK_STEPS_MS: readonly number[] = [30_000, 60_000, 300_000, 900_000, 1_800_000];

export const PIN_VALIDITY_DAYS: number | null = 90;

export const SIMPLE_PIN_PATTERNS: readonly SimplePinPattern[] | null = [
  'repeated',
  'ascending',
  'descending',
];

// Sesión: días sin validar con el servidor tras los que el PIN no basta y se pide un código nuevo. null = sin límite.
export const OFFLINE_MAX_DAYS: number | null = 60;

// PENDIENTE de FVL: tiempo en segundo plano tras el que se vuelve a pedir el PIN. null = desactivado.
export const LOCK_AFTER_BACKGROUND_MS: number | null = null;

export const securityPolicy: SecurityPolicy = {
  maxPinAttempts: MAX_PIN_ATTEMPTS,
  pinLockStepsMs: PIN_LOCK_STEPS_MS,
  pinValidityDays: PIN_VALIDITY_DAYS,
  simplePinPatterns: SIMPLE_PIN_PATTERNS,
  offlineMaxDays: OFFLINE_MAX_DAYS,
  lockAfterBackgroundMs: LOCK_AFTER_BACKGROUND_MS,
};
