/**
 * Shape of a change waiting in the outbox to reach the server, and the
 * aggregated status shown to the user. Independent of any business entity;
 * the attention-related fields stay empty for entities that are not attentions.
 *
 * @author Juan David Romero
 * @version 1.2.0
 */

export const OUTBOX_OPERATIONS = ['create', 'update', 'delete'] as const;

export type OutboxOperation = (typeof OUTBOX_OPERATIONS)[number];

// `conflict` no se reintenta: espera la versión del servidor (CA-E04.5).
export const OUTBOX_ENTRY_STATUSES = ['pending', 'sending', 'failed', 'conflict'] as const;

export type OutboxEntryStatus = (typeof OUTBOX_ENTRY_STATUSES)[number];

// Motivo con el que una operación pasa a `failed` al agotar sus intentos. Quien lo recibe no sabe si el
// servidor la aplicó (no hubo respuesta definitiva), a diferencia de un 4xx, que sí fue una respuesta.
export const MAX_ATTEMPTS_REASON_PREFIX = 'max-attempts:';

// Verdadero si la operación pudo haber llegado al servidor sin que la app lo supiera.
export const mayHaveBeenApplied = (entry: {
  readonly status: string;
  readonly lastError: string | null;
}): boolean =>
  entry.status === 'failed' && (entry.lastError ?? '').startsWith(MAX_ATTEMPTS_REASON_PREFIX);

export type OutboxEntry = {
  readonly id: string;
  readonly entity: string;
  readonly operation: OutboxOperation;
  readonly payload: unknown;
  readonly idempotencyKey: string;
  readonly status: OutboxEntryStatus;
  readonly attempts: number;
  readonly lastError: string | null;
  readonly createdAt: number;
  readonly nextAttemptAt: number;
  // Atención a la que pertenece la operación; vacío si la entidad no es una atención.
  readonly attentionId: string | null;
  // `localRevision` con la que se armó el cuerpo; sirve para saber qué confirmó el servidor.
  readonly payloadRevision: number;
  // SHA-256 hexadecimal del cuerpo canónico; vacío si no se calculó.
  readonly fingerprint: string | null;
  // Última vez que se ofreció al envío (milisegundos UTC); vacío si nunca.
  readonly lastAttemptAt: number | null;
};

// Valores de las columnas nuevas para una entrada que no es de una atención.
export const NON_ATTENTION_FIELDS = {
  attentionId: null,
  payloadRevision: 1,
  fingerprint: null,
  lastAttemptAt: null,
} as const;

export type OutboxStatus = {
  readonly pending: number;
  readonly sending: number;
  readonly failed: number;
  readonly conflict: number;
  readonly isSyncing: boolean;
};

export const EMPTY_OUTBOX_STATUS: OutboxStatus = {
  pending: 0,
  sending: 0,
  failed: 0,
  conflict: 0,
  isSyncing: false,
};

export const isOutboxOperation = (value: unknown): value is OutboxOperation =>
  OUTBOX_OPERATIONS.some((operation) => operation === value);

export const isOutboxEntryStatus = (value: unknown): value is OutboxEntryStatus =>
  OUTBOX_ENTRY_STATUSES.some((status) => status === value);
