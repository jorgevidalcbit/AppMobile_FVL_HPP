/**
 * Safe error logging for storage and sync failures. Only an allow-list of
 * short, technical fields can reach the log (code, component, duration…);
 * anything else (payloads, clinical data, credentials, tokens, messages from
 * the engine) is dropped by construction, not by redaction (BR-DB-08).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { isAppError } from './app-error';

export const ALLOWED_LOG_FIELDS = [
  'code',
  'component',
  'operation',
  'durationMs',
  'status',
  'attempts',
] as const;

export type AllowedLogField = (typeof ALLOWED_LOG_FIELDS)[number];

export type SafeLogFields = Partial<Record<AllowedLogField, string | number>>;

export type LogSink = (line: string) => void;

// Solo identificadores técnicos: sin espacios ni signos, así que un texto libre o clínico no cabe.
const TOKEN_PATTERN = /^[A-Za-z0-9._:-]{1,64}$/;
const MAX_NUMBER = 1_000_000_000_000;

const isAllowedField = (key: string): key is AllowedLogField =>
  ALLOWED_LOG_FIELDS.some((field) => field === key);

const isSafeValue = (value: unknown): value is string | number =>
  (typeof value === 'string' && TOKEN_PATTERN.test(value)) ||
  (typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= MAX_NUMBER);

export const toSafeFields = (candidate: Readonly<Record<string, unknown>>): SafeLogFields =>
  Object.fromEntries(
    Object.entries(candidate).filter(([key, value]) => isAllowedField(key) && isSafeValue(value)),
  );

// De un error solo se toma el código estable; el mensaje y la traza no se registran.
export const errorFields = (error: unknown): SafeLogFields =>
  toSafeFields({ code: isAppError(error) ? error.code : 'unknown' });

export type SafeLogger = {
  readonly error: (fields: Readonly<Record<string, unknown>>) => void;
  readonly storageFailure: (component: string, error: unknown, durationMs?: number) => void;
};

export const createSafeLogger = (sink: LogSink): SafeLogger => {
  const write = (level: string, fields: SafeLogFields): void => {
    // El registro nunca debe romper la operación que lo origina.
    try {
      sink(JSON.stringify({ level, ...fields }));
    } catch {
      // Sin destino disponible: se omite.
    }
  };
  return {
    error: (fields) => write('error', toSafeFields(fields)),
    storageFailure: (component, error, durationMs) =>
      write('error', {
        ...errorFields(error),
        ...toSafeFields({ component, durationMs }),
      }),
  };
};

export const NOOP_LOGGER: SafeLogger = createSafeLogger(() => undefined);
