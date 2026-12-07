/**
 * Delivers outbox requests through the authenticated HTTP client, which
 * already renews the session once on a 401 (one renewal at a time, shared by
 * concurrent requests). A 401 that still comes back is therefore definitive.
 * Every send carries the idempotency key and has a hard time limit: after it,
 * the send counts as unanswered (safe, because the server answers a repeated
 * key with the saved result). The answer is classified by `classifyResponse`.
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

import { isAxiosError, type AxiosInstance } from 'axios';

import type { OutboxTransport } from '../application/outbox-transport';
import {
  classifyResponse,
  IDEMPOTENCY_HEADER,
  SEND_TIMEOUT_MS,
  type SendOutcome,
} from '../domain/sync-contract';

// Lee una cabecera sin importar si llega como `AxiosHeaders` o como objeto plano.
const headerValue = (headers: unknown, name: string): string | null => {
  if (typeof headers !== 'object' || headers === null) {
    return null;
  }
  const getter = (headers as { readonly get?: unknown }).get;
  if (typeof getter === 'function') {
    const value: unknown = getter.call(headers, name);
    return typeof value === 'string' ? value : null;
  }
  const found = Object.entries(headers).find(([key]) => key.toLowerCase() === name);
  return typeof found?.[1] === 'string' ? found[1] : null;
};

const toOutcome = (error: unknown): SendOutcome => {
  if (!isAxiosError(error)) {
    return { kind: 'transient', reason: 'unexpected-error', retryAfterSeconds: null };
  }
  // Sin respuesta: sin red o tiempo agotado. Reenviar es seguro por la llave de idempotencia.
  if (!error.response) {
    return { kind: 'network' };
  }
  const { status, data, headers } = error.response;
  return classifyResponse({ status, data, retryAfter: headerValue(headers, 'retry-after') });
};

export type HttpOutboxTransportOptions = {
  readonly timeoutMs?: number;
};

export const createHttpOutboxTransport = (
  getClient: () => AxiosInstance,
  { timeoutMs = SEND_TIMEOUT_MS }: HttpOutboxTransportOptions = {},
): OutboxTransport => ({
  send: async (request, idempotencyKey) => {
    // El cliente corta a los 15 s por defecto; esta señal pone el tope del envío completo.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await getClient().request({
        method: request.method,
        url: request.path,
        data: request.body,
        headers: { [IDEMPOTENCY_HEADER]: idempotencyKey },
        timeout: timeoutMs,
        signal: controller.signal,
      });
      return classifyResponse({
        status: response.status,
        data: response.data,
        retryAfter: headerValue(response.headers, 'retry-after'),
      });
    } catch (error) {
      return toOutcome(error);
    } finally {
      clearTimeout(timer);
    }
  },
});
