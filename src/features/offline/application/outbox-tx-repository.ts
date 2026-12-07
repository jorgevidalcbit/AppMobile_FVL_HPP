/**
 * Contract to read and write the outbox of one attention inside a unit of
 * work, so a change and its pending operation share the same transaction, and
 * so the result of a send is applied to the queue and to the attention
 * together.
 *
 * @author Jorge Vidal Orozco
 * @version 1.2.0
 */

import type { Tx } from '../../../core/database/unit-of-work';
import type { OutboxEntry } from '../domain/outbox-entry';

export type OutboxTxRepository = {
  // Operaciones de la atención en orden de llegada (no más de cuatro por los índices únicos).
  readonly forAttention: (tx: Tx, attentionId: string) => Promise<readonly OutboxEntry[]>;
  readonly insert: (tx: Tx, entry: OutboxEntry) => Promise<void>;
  readonly remove: (tx: Tx, id: string) => Promise<void>;
  // La `pending` pasa a `sending`: ya se ofreció a la red y puede haber llegado al servidor, así que
  // se conserva (misma llave) para reenviarla antes que la operación nueva de la atención.
  readonly keepForResend: (tx: Tx, id: string) => Promise<void>;
  // La operación queda `failed` con un motivo corto; no consume ni reinicia intentos.
  readonly markFailed: (tx: Tx, id: string, reason: string) => Promise<void>;
  // La operación queda `conflict`: no se reintenta hasta que el usuario resuelva.
  readonly markConflict: (tx: Tx, id: string, reason: string) => Promise<void>;
  // Quita las operaciones `pending` de la atención salvo `exceptId` (el cuerpo se rearma desde la atención).
  readonly removePending: (tx: Tx, attentionId: string, exceptId: string) => Promise<void>;
  // Quita las `failed` de la atención salvo una: una operación posterior ya trae todo el cuerpo.
  readonly removeFailedExcept: (tx: Tx, attentionId: string, keepId: string) => Promise<void>;
  // Quita las `pending` y `failed` con una revisión igual o menor a la ya confirmada por el servidor.
  readonly removeSuperseded: (tx: Tx, attentionId: string, upToRevision: number) => Promise<void>;
  // `failed` → `pending` con 0 intentos, ahora y la misma llave. Con `attentionId` solo esa atención.
  // Si la atención ya tiene una `pending` más nueva, la fallida se descarta (no hay dos `pending`).
  // Devuelve cuántas operaciones volvieron a la cola.
  readonly retryFailed: (tx: Tx, now: number, attentionId: string | null) => Promise<number>;
};
