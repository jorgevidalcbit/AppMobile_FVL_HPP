/**
 * Texts of the PIN lock countdown: the clock shown on screen and the sentence read by the screen
 * reader. Pure, so the rounding is tested without rendering.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;

// Los segundos que faltan, redondeados hacia arriba: nunca se muestra «00:00» con tiempo por esperar.
export const lockSecondsLeft = (remainingMs: number): number =>
  Math.max(0, Math.ceil(remainingMs / MS_PER_SECOND));

const twoDigits = (value: number): string => String(value).padStart(2, '0');

// «mm:ss» para la cuenta regresiva de la pantalla.
export const formatLockClock = (remainingMs: number): string => {
  const seconds = lockSecondsLeft(remainingMs);
  return `${twoDigits(Math.floor(seconds / SECONDS_PER_MINUTE))}:${twoDigits(seconds % SECONDS_PER_MINUTE)}`;
};

// Frase para el lector de pantalla: no cambia cada segundo, así que se anuncia una sola vez por bloqueo.
export const spokenLockTime = (remainingMs: number): string => {
  const seconds = lockSecondsLeft(remainingMs);
  if (seconds < SECONDS_PER_MINUTE) {
    return seconds === 1 ? '1 segundo' : `${seconds} segundos`;
  }
  const minutes = Math.ceil(seconds / SECONDS_PER_MINUTE);
  return minutes === 1 ? '1 minuto' : `${minutes} minutos`;
};
