/**
 * In-memory stand-in for the sync endpoint, with the rules that matter to the
 * app: a repeated idempotency key answers the saved result (and `422` if the
 * body is different), the version the app sends must be the current one (else
 * `409`), a creation answers `201` and an update `200`. Faults can be scripted
 * per call, including «the server applied it but the answer was lost».
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { OutboxTransport } from '../../src/features/offline/application/outbox-transport';
import {
  serializeCanonical,
  type BodyAttention,
  type SyncRequestBody,
} from '../../src/features/offline/domain/canonical-body';
import type { SendOutcome } from '../../src/features/offline/domain/sync-contract';
import { nodeSha256 } from './hpp-contract';

export type Fault =
  | 'network' // la petición no llegó
  | 'lose-response' // el servidor la aplicó, pero la respuesta no volvió
  | 'unauthorized'
  | 'unavailable' // 503 con Retry-After
  | 'rate-limited' // 429
  | 'rejected'; // 422

export type ServerCall = { readonly key: string; readonly versionBase: string | null };

export const versionText = (counter: number): string => {
  const bytes = Buffer.alloc(8);
  bytes.writeBigUInt64BE(BigInt(counter));
  return bytes.toString('base64');
};

export const createFakeHppServer = () => {
  const versions = new Map<string, number>();
  const receipts = new Map<string, { readonly fingerprint: string; readonly version: string }>();
  const stored = new Map<string, BodyAttention>();
  const calls: ServerCall[] = [];
  const faults: Fault[] = [];

  const apply = async (key: string, body: SyncRequestBody): Promise<SendOutcome> => {
    const id = body.atencion.episodioId;
    const fingerprint = await nodeSha256.hex(serializeCanonical({ atencion: body.atencion }));
    const receipt = receipts.get(key);
    if (receipt) {
      return receipt.fingerprint === fingerprint
        ? { kind: 'sent', status: 200, version: receipt.version }
        : { kind: 'rejected', reason: 'HTTP 422: HPP_CLAVE_REUTILIZADA' };
    }
    const current = versions.get(id);
    const currentText = current === undefined ? null : versionText(current);
    if (body.versionBase !== currentText) {
      return {
        kind: 'conflict',
        server: {
          serverVersion: currentText,
          summary: JSON.stringify({
            eventos: stored.get(id)?.eventos.length ?? 0,
            estados: stored.get(id)?.estados.length ?? 0,
            cerrada: stored.get(id)?.cerradoEn !== null,
          }),
        },
      };
    }
    const next = (current ?? 0) + 1;
    versions.set(id, next);
    receipts.set(key, { fingerprint, version: versionText(next) });
    stored.set(id, body.atencion);
    return { kind: 'sent', status: current === undefined ? 201 : 200, version: versionText(next) };
  };

  const transport: OutboxTransport = {
    send: async (request, key) => {
      const body = request.body as SyncRequestBody;
      calls.push({ key, versionBase: body.versionBase });
      const fault = faults.shift();
      switch (fault) {
        case 'network':
          return { kind: 'network' };
        case 'unauthorized':
          return { kind: 'unauthorized' };
        case 'unavailable':
          return {
            kind: 'transient',
            reason: 'HTTP 503: BASE_NO_DISPONIBLE',
            retryAfterSeconds: 34,
          };
        case 'rate-limited':
          return {
            kind: 'transient',
            reason: 'HTTP 429: RATE_LIMIT_EXCEDIDO',
            retryAfterSeconds: null,
          };
        case 'rejected':
          // Una llave ya aplicada se contesta con su resultado guardado antes de validar nada.
          return receipts.has(key)
            ? apply(key, body)
            : { kind: 'rejected', reason: 'HTTP 422: HPP_EVENTO_MODIFICADO' };
        case 'lose-response':
          await apply(key, body);
          return { kind: 'network' };
        default:
          return apply(key, body);
      }
    },
  };

  return {
    transport,
    calls,
    // Los fallos se consumen uno por llamada, en orden.
    script: (...next: Fault[]): void => {
      faults.push(...next);
    },
    // Descarta los fallos que no se llegaron a usar (la cola estaba vacía o se detuvo antes).
    clearFaults: (): void => {
      faults.length = 0;
    },
    // Cuántas llaves distintas llegaron al servidor y cuántas veces se aplicó algo.
    appliedCount: (): number => receipts.size,
    versionOf: (attentionId: string): string | null => {
      const counter = versions.get(attentionId);
      return counter === undefined ? null : versionText(counter);
    },
    // Lo último que el servidor guardó de la atención (para comprobar que no se perdió nada).
    storedAttention: (attentionId: string): BodyAttention | undefined => stored.get(attentionId),
    // Simula que otro dispositivo editó la atención: la versión del servidor avanza.
    editFromAnotherDevice: (attentionId: string): void => {
      versions.set(attentionId, (versions.get(attentionId) ?? 0) + 1);
    },
  };
};

export type FakeHppServer = ReturnType<typeof createFakeHppServer>;
