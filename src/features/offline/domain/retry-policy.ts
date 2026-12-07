/**
 * Exponential backoff with a cap for outbox entries that failed for a
 * temporary reason (server error, timeout, rate limit). Pure functions: the
 * random number for the jitter is received as a parameter. A `Retry-After`
 * from the server can only lengthen the wait, and no wait ever goes beyond the
 * cap (BR-SYNC-05, RNF-06).
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

export type RetryPolicy = {
  readonly baseDelayMs: number;
  readonly maxDelayMs: number;
  readonly maxAttempts: number;
};

// Valores técnicos (no de FVL): 30 s, 1 min, 2 min… hasta 30 min, y 8 intentos antes de pasar a failed.
export const RETRY_POLICY: RetryPolicy = {
  baseDelayMs: 30_000,
  maxDelayMs: 30 * 60_000,
  maxAttempts: 8,
};

// Espera nominal (sin variación) después del intento `attempts`; `attempts` ya incluye el que falló.
export const nominalDelayMs = (attempts: number, policy: RetryPolicy): number =>
  Math.min(policy.maxDelayMs, policy.baseDelayMs * 2 ** Math.max(0, attempts - 1));

// Un Retry-After válido son segundos enteros no negativos; cualquier otro valor se ignora.
const retryAfterMs = (retryAfterSeconds: number | null | undefined): number =>
  retryAfterSeconds !== null &&
  retryAfterSeconds !== undefined &&
  Number.isFinite(retryAfterSeconds) &&
  retryAfterSeconds >= 0
    ? retryAfterSeconds * 1_000
    : 0;

// `random` está en [0, 1). El resultado queda entre la mitad y el total de la espera nominal; si el
// servidor pidió esperar más, se respeta, pero nunca más allá del tope (ahora + `maxDelayMs`).
export const retryDelayMs = (
  attempts: number,
  random: number,
  policy: RetryPolicy,
  retryAfterSeconds?: number | null,
): number => {
  const nominal = nominalDelayMs(attempts, policy);
  // Jitter "equal": entre 50 % y 100 % de la espera, para que los teléfonos no reintenten a la vez tras una caída.
  const jittered = Math.round(nominal / 2 + (nominal / 2) * random);
  return Math.min(policy.maxDelayMs, Math.max(jittered, retryAfterMs(retryAfterSeconds)));
};

export const hasExhaustedAttempts = (attempts: number, policy: RetryPolicy): boolean =>
  attempts >= policy.maxAttempts;
