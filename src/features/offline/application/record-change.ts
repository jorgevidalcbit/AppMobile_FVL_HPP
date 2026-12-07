/**
 * Registers the pending operation of an attention's change, inside the same
 * transaction that saved the change (BR-DB-01, BR-SYNC-03). Each operation
 * carries the whole canonical body, so a newer one supersedes older unsent
 * ones. Per attention there is at most one `pending`, one `sending` and one
 * `failed` or `conflict` operation:
 *
 * | already queued                       | result                                      |
 * |--------------------------------------|---------------------------------------------|
 * | same revision                        | nothing (re-registering it is a no-op)      |
 * | `conflict`                           | nothing is queued; the change stays local   |
 * | `pending` never offered, `failed`    | replaced by the new one (new key, 0 attempts) |
 * | `pending` already offered to the network | kept as `sending`; the new one is added as a second `pending` |
 * | `failed` for exhausted attempts      | kept; the new one is added behind it        |
 * | `sending`                            | the new one is added as a second `pending`  |
 * | nothing                              | the new one is added                        |
 *
 * An operation that was offered to the network, or that failed by exhausting
 * its attempts, may have reached the server without the app knowing (the
 * answer was lost, no definitive answer ever came). Replacing it would give the
 * newer body another key and a version base that does not include the first
 * one, and the server would report a conflict against the app itself. It is
 * kept with its key and settled first; the server answers it with the saved
 * result and the newer operation then starts from the version it left.
 *
 * @author Jorge Vidal Orozco
 * @version 1.2.0
 */

import type { Tx } from '../../../core/database/unit-of-work';
import { createAppError } from '../../../core/errors/app-error';
import type { Clock } from '../../../core/runtime/clock';
import type { IdGenerator } from '../../../core/runtime/id-generator';
import { mayHaveBeenApplied, type OutboxEntry, type OutboxOperation } from '../domain/outbox-entry';
import type { OutboxTxRepository } from './outbox-tx-repository';

export type RecordChangeInput = {
  readonly entity: string;
  readonly attentionId: string;
  readonly operation: OutboxOperation;
  // Cuerpo canónico completo; se guarda como JSON.
  readonly payload: unknown;
  // `localRevision` de la atención con la que se armó el cuerpo.
  readonly payloadRevision: number;
  readonly fingerprint: string;
};

export type RecordChangeResult =
  | { readonly kind: 'queued'; readonly entry: OutboxEntry; readonly replaced: number }
  | { readonly kind: 'unchanged'; readonly entry: OutboxEntry }
  | { readonly kind: 'blocked-by-conflict' };

export type RecordChangeDeps = {
  readonly repository: OutboxTxRepository;
  readonly ids: IdGenerator;
  readonly clock: Clock;
};

const isReplaceable = (entry: OutboxEntry): boolean =>
  (entry.status === 'pending' || entry.status === 'failed') && !mayHaveBeenApplied(entry);

// Ya se ofreció a la red: no se sabe si llegó al servidor.
const wasOffered = (entry: OutboxEntry): boolean =>
  entry.status === 'pending' && entry.lastAttemptAt !== null;

const isValidInput = (input: RecordChangeInput): boolean =>
  input.entity.trim() !== '' &&
  input.attentionId !== '' &&
  Number.isInteger(input.payloadRevision) &&
  input.payloadRevision >= 1 &&
  input.fingerprint !== '';

export const recordChange =
  ({ repository, ids, clock }: RecordChangeDeps) =>
  async (tx: Tx, input: RecordChangeInput): Promise<RecordChangeResult> => {
    if (!isValidInput(input)) {
      throw createAppError('invalid-input', 'The change is not valid');
    }
    const queued = await repository.forAttention(tx, input.attentionId);
    if (queued.some((entry) => entry.status === 'conflict')) {
      return { kind: 'blocked-by-conflict' };
    }
    const sameRevision = queued.find((entry) => entry.payloadRevision === input.payloadRevision);
    if (sameRevision) {
      return { kind: 'unchanged', entry: sameRevision };
    }
    // Una revisión menor que la ya encolada indica un error de programación, no un reintento.
    if (queued.some((entry) => entry.payloadRevision > input.payloadRevision)) {
      throw createAppError('invalid-input', 'The revision is older than the queued one');
    }
    const hasSending = queued.some((entry) => entry.status === 'sending');
    // Con una `sending` ya en la cola, la `pending` es la segunda y nunca se ofreció: se reemplaza.
    const kept = hasSending ? [] : queued.filter(wasOffered);
    const replaceable = queued.filter((entry) => isReplaceable(entry) && !kept.includes(entry));
    for (const entry of replaceable) {
      await repository.remove(tx, entry.id);
    }
    // Primero deja de ser `pending` y luego entra la nueva: solo puede haber una `pending` por atención.
    for (const entry of kept) {
      await repository.keepForResend(tx, entry.id);
    }
    const now = clock.now();
    const entry: OutboxEntry = {
      id: ids.uuid(),
      entity: input.entity.trim(),
      operation: input.operation,
      payload: input.payload,
      // Llave nueva: el cuerpo cambió; los reintentos del mismo cuerpo conservan esta.
      idempotencyKey: ids.uuid(),
      status: 'pending',
      attempts: 0,
      lastError: null,
      createdAt: now,
      nextAttemptAt: now,
      attentionId: input.attentionId,
      payloadRevision: input.payloadRevision,
      fingerprint: input.fingerprint,
      lastAttemptAt: null,
    };
    await repository.insert(tx, entry);
    return { kind: 'queued', entry, replaced: replaceable.length };
  };
