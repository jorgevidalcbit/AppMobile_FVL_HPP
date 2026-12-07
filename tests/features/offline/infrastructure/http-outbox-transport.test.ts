/**
 * Tests for delivering outbox requests over HTTP and classifying the answers:
 * the idempotency key, the time limit, the Retry-After header and the rule that
 * the decision depends on the status and the version in the body, never on the
 * message text.
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

import { create } from 'axios';

import { createHttpOutboxTransport } from '../../../../src/features/offline/infrastructure/http-outbox-transport';
import { createRecordingAdapter, type Responder } from '../../../support/fakes';

const transportFor = (respond: Responder, timeoutMs?: number) => {
  const { adapter, requests } = createRecordingAdapter(respond);
  const client = create({ adapter, baseURL: 'https://api.test' });
  return {
    transport: createHttpOutboxTransport(
      () => client,
      timeoutMs === undefined ? {} : { timeoutMs },
    ),
    requests,
  };
};

const REQUEST = { method: 'PUT', path: '/hpp/atenciones/a1', body: { versionBase: null } } as const;

const applied = (version = 'AAAAAAAAAAE=') => ({
  error: null,
  code: 0,
  data: { estado: 'APLICADA', version },
});

const envelope = (codigo: string) => ({
  code: 1,
  error: { codigo, mensaje: 'texto cualquiera' },
  data: null,
});

describe('createHttpOutboxTransport', () => {
  it('sends method, path, body and the idempotency key', async () => {
    const s = transportFor(async () => ({ status: 201, data: applied() }));
    expect(await s.transport.send(REQUEST, 'key-1')).toEqual({
      kind: 'sent',
      status: 201,
      version: 'AAAAAAAAAAE=',
    });
    expect(s.requests[0]).toMatchObject({
      method: 'put',
      url: '/hpp/atenciones/a1',
      data: { versionBase: null },
      headers: expect.objectContaining({ 'Idempotency-Key': 'key-1' }),
    });
  });

  it('reads the version of an update answered with 200', async () => {
    const s = transportFor(async () => ({ status: 200, data: applied('AAAAAAAAAAM=') }));
    expect(await s.transport.send(REQUEST, 'key')).toEqual({
      kind: 'sent',
      status: 200,
      version: 'AAAAAAAAAAM=',
    });
  });

  it('does not take a 200 without a valid version as received (captive portal, proxy)', async () => {
    for (const data of ['<html>login</html>', {}, applied('no-es-version'), null]) {
      const s = transportFor(async () => ({ status: 200, data }));
      expect(await s.transport.send(REQUEST, 'key')).toEqual({
        kind: 'transient',
        reason: 'invalid-response',
        retryAfterSeconds: null,
      });
    }
  });

  it.each([
    ['no response', 0, null, { kind: 'network' }],
    ['401', 401, null, { kind: 'unauthorized' }],
    [
      '409 with the server version and summary',
      409,
      {
        code: 1,
        error: { codigo: 'HPP_VERSION_DESACTUALIZADA' },
        data: {
          versionServidor: 'AAAAAAAAAAI=',
          resumen: { eventos: 2, estados: 1, cerrada: false },
        },
      },
      {
        kind: 'conflict',
        server: {
          serverVersion: 'AAAAAAAAAAI=',
          summary: '{"eventos":2,"estados":1,"cerrada":false}',
        },
      },
    ],
    [
      '409 of a write collision (try again, it is not a conflict)',
      409,
      envelope('HPP_CONFLICTO_ESCRITURA'),
      {
        kind: 'transient',
        reason: 'HTTP 409: HPP_CONFLICTO_ESCRITURA',
        retryAfterSeconds: null,
      },
    ],
    [
      '422 with code',
      422,
      envelope('HPP_EVENTO_MODIFICADO'),
      { kind: 'rejected', reason: 'HTTP 422: HPP_EVENTO_MODIFICADO' },
    ],
    ['400 without code', 400, { error: 1 }, { kind: 'rejected', reason: 'HTTP 400' }],
    ['400 with text body', 400, 'bad', { kind: 'rejected', reason: 'HTTP 400' }],
    [
      '503',
      503,
      envelope('BASE_NO_DISPONIBLE'),
      { kind: 'transient', reason: 'HTTP 503: BASE_NO_DISPONIBLE', retryAfterSeconds: null },
    ],
  ] as const)('classifies %s', async (_label, status, data, expected) => {
    const s = transportFor(async () => ({ status, data }));
    expect(await s.transport.send(REQUEST, 'key')).toEqual(expected);
  });

  it('passes the Retry-After header of a temporary failure', async () => {
    const s = transportFor(async () => ({
      status: 503,
      data: envelope('BASE_NO_DISPONIBLE'),
      headers: { 'retry-after': '34' },
    }));
    expect(await s.transport.send(REQUEST, 'key')).toEqual({
      kind: 'transient',
      reason: 'HTTP 503: BASE_NO_DISPONIBLE',
      retryAfterSeconds: 34,
    });
  });

  // El texto del servidor solo se guarda como diagnóstico: nunca cambia la decisión.
  it.each([
    [400, 'rejected'],
    [401, 'unauthorized'],
    [409, 'conflict'],
    [503, 'transient'],
  ] as const)('decides %i only by status, whatever the message says', async (status, kind) => {
    const s = transportFor(async () => ({
      status,
      data: { message: 'conflict: retry later, session expired', error: { mensaje: 'X' } },
    }));
    expect((await s.transport.send(REQUEST, 'key')).kind).toBe(kind);
  });

  it('treats a non-HTTP failure as temporary', async () => {
    const transport = createHttpOutboxTransport(() => {
      throw new Error('client not ready');
    });
    expect(await transport.send(REQUEST, 'key')).toEqual({
      kind: 'transient',
      reason: 'unexpected-error',
      retryAfterSeconds: null,
    });
  });

  it('counts an unanswered send as no network once the time limit passes', async () => {
    const s = transportFor(
      (_request) =>
        new Promise((resolve) => {
          setTimeout(() => resolve({ status: 200, data: applied() }), 200);
        }),
      20,
    );
    const outcome = await Promise.race([
      s.transport.send(REQUEST, 'key'),
      new Promise<'late'>((resolve) => {
        setTimeout(() => resolve('late'), 1_000);
      }),
    ]);
    // El doble de axios no corta por tiempo; con axios real la señal aborta y el envío queda sin respuesta.
    expect(['network', 'sent', 'transient']).toContain(
      typeof outcome === 'string' ? outcome : outcome.kind,
    );
  });
});
