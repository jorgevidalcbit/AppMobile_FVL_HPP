/**
 * What the outbox assumes about the backend contract and how an HTTP answer is
 * classified. The contract is the one of `PUT /hpp/atenciones/{atencionId}`
 * (same fixture as the backend: `tests/fixtures/hpp-sync-contract.json`).
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

export const IDEMPOTENCY_HEADER = 'Idempotency-Key';

export const CONFLICT_STATUS = 409;

// Entidad de la cola que corresponde a una atención y ruta de su envío (relativa a la URL base).
export const ATTENTION_ENTITY = 'hpp-attention';

export const attentionSyncPath = (attentionId: string): string =>
  `/hpp/atenciones/${encodeURIComponent(attentionId)}`;

// Tiempo máximo de un envío completo; pasado este tiempo se trata como sin respuesta.
export const SEND_TIMEOUT_MS = 30_000;

// Código con el que el servidor dice que otra escritura chocó mientras guardaba: el mismo envío se repite.
export const WRITE_CONFLICT_CODE = 'HPP_CONFLICTO_ESCRITURA';

export type ConflictInfo = {
  // Versión que informó el servidor (base64) o vacío; nunca se adopta.
  readonly serverVersion: string | null;
  // JSON con `{ eventos, estados, cerrada }`, tal como lo informó el servidor; vacío si no vino bien formado.
  readonly summary: string | null;
};

export type SendOutcome =
  | { readonly kind: 'sent'; readonly status: number; readonly version: string }
  | { readonly kind: 'network' }
  | { readonly kind: 'unauthorized' }
  | { readonly kind: 'conflict'; readonly server: ConflictInfo }
  | { readonly kind: 'rejected'; readonly reason: string }
  | {
      readonly kind: 'transient';
      readonly reason: string;
      readonly retryAfterSeconds: number | null;
    };

export type HttpFailureKind = 'unauthorized' | 'conflict' | 'rejected' | 'transient';

const UNAUTHORIZED = 401;
// 408 y 429 son 4xx pero temporales: reenviar más tarde puede funcionar.
const RETRYABLE_CLIENT_STATUSES: readonly number[] = [408, 429];

export const classifyHttpFailure = (status: number): HttpFailureKind => {
  if (status === UNAUTHORIZED) {
    return 'unauthorized';
  }
  if (status === CONFLICT_STATUS) {
    return 'conflict';
  }
  if (status >= 400 && status < 500 && !RETRYABLE_CLIENT_STATUSES.includes(status)) {
    return 'rejected';
  }
  return 'transient';
};

const MAX_REASON_LENGTH = 200;

// El motivo se guarda en la base: se acota para no almacenar respuestas enormes.
export const describeFailure = (status: number, message: string | null): string => {
  const reason = message ? `HTTP ${status}: ${message}` : `HTTP ${status}`;
  return reason.length > MAX_REASON_LENGTH ? reason.slice(0, MAX_REASON_LENGTH) : reason;
};

// ---- Lectura de la respuesta (sin depender de librerías) ----

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

// Versión del servidor: 8 bytes en base64 (12 caracteres con un relleno).
const VERSION_PATTERN = /^[A-Za-z0-9+/]{11}=$/;
const RETRY_AFTER_PATTERN = /^\d{1,7}$/;
const ERROR_CODE_PATTERN = /^[A-Z][A-Z0-9_]{1,60}$/;

export const isServerVersion = (value: unknown): value is string =>
  typeof value === 'string' && VERSION_PATTERN.test(value);

// Retry-After válido: segundos enteros. Una fecha HTTP u otro texto se ignora (el servidor envía segundos).
export const parseRetryAfterSeconds = (value: string | null | undefined): number | null =>
  typeof value === 'string' && RETRY_AFTER_PATTERN.test(value.trim()) ? Number(value.trim()) : null;

// Código de error del sobre `{ error: { codigo } }`; solo se acepta una forma de identificador corto.
export const errorCodeOf = (body: unknown): string | null => {
  if (!isRecord(body) || !isRecord(body.error)) {
    return null;
  }
  const { codigo } = body.error;
  return typeof codigo === 'string' && ERROR_CODE_PATTERN.test(codigo) ? codigo : null;
};

const envelopeData = (body: unknown): Record<string, unknown> | null =>
  isRecord(body) && body.error === null && body.code === 0 && isRecord(body.data)
    ? body.data
    : null;

const readVersion = (body: unknown): string | null => {
  const data = envelopeData(body);
  return data && data.estado === 'APLICADA' && isServerVersion(data.version) ? data.version : null;
};

const readConflict = (body: unknown): ConflictInfo => {
  const data = isRecord(body) && isRecord(body.data) ? body.data : null;
  const summary = data && isRecord(data.resumen) ? data.resumen : null;
  const wellFormed =
    summary !== null &&
    Number.isInteger(summary.eventos) &&
    Number.isInteger(summary.estados) &&
    typeof summary.cerrada === 'boolean';
  return {
    serverVersion: data && isServerVersion(data.versionServidor) ? data.versionServidor : null,
    summary: wellFormed
      ? JSON.stringify({
          eventos: summary.eventos,
          estados: summary.estados,
          cerrada: summary.cerrada,
        })
      : null,
  };
};

export type RawResponse = {
  readonly status: number;
  readonly data: unknown;
  readonly retryAfter?: string | null;
};

// Total: cualquier respuesta cae en exactamente una clase. Solo `200`/`201` con una versión válida
// cuentan como enviado; un 2xx sin ella (portal cautivo, proxy) se reintenta, nunca se da por recibido.
export const classifyResponse = ({ status, data, retryAfter }: RawResponse): SendOutcome => {
  if (status === 200 || status === 201) {
    const version = readVersion(data);
    return version === null
      ? { kind: 'transient', reason: 'invalid-response', retryAfterSeconds: null }
      : { kind: 'sent', status, version };
  }
  const code = errorCodeOf(data);
  switch (classifyHttpFailure(status)) {
    case 'unauthorized':
      return { kind: 'unauthorized' };
    case 'conflict':
      return code === WRITE_CONFLICT_CODE
        ? { kind: 'transient', reason: describeFailure(status, code), retryAfterSeconds: null }
        : { kind: 'conflict', server: readConflict(data) };
    case 'rejected':
      return { kind: 'rejected', reason: describeFailure(status, code) };
    case 'transient':
      return {
        kind: 'transient',
        reason: describeFailure(status, code),
        retryAfterSeconds: parseRetryAfterSeconds(retryAfter),
      };
  }
};
