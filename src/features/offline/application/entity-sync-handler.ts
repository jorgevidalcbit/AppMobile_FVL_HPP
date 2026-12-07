/**
 * Contract each feature implements to send its entity to the backend: it only
 * declares the entity name and how an outbox entry becomes an HTTP request.
 * What happens with the answer (applying the version, recording a conflict,
 * deleting) is decided by the sync outcome, not by the handler.
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

import type { OutboxEntry } from '../domain/outbox-entry';

export type OutboxRequest = {
  readonly method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  // Relativa a la URL base del backend, p. ej. `/hpp/atenciones/{id}`.
  readonly path: string;
  readonly body?: unknown;
};

export type EntitySyncHandler = {
  readonly entity: string;
  // Se evalúa justo antes de enviar (así lee la versión base más reciente). Puede lanzar si el
  // payload guardado no es válido; la entrada pasa a 'failed'.
  readonly toRequest: (entry: OutboxEntry) => OutboxRequest | Promise<OutboxRequest>;
};
