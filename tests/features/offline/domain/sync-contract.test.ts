/**
 * Tests for the classification of HTTP answers against the shared contract
 * fixture and for the stored reason.
 *
 * @author Juan David Romero
 * @version 1.3.0
 */

import {
  attentionSyncPath,
  classifyHttpFailure,
  classifyResponse,
  CONFLICT_STATUS,
  describeFailure,
  errorCodeOf,
  parseRetryAfterSeconds,
} from '../../../../src/features/offline/domain/sync-contract';
import { contractCase, loadContract, WILDCARD } from '../../../support/hpp-contract';

describe('classifyHttpFailure', () => {
  it.each([
    [401, 'unauthorized'],
    [CONFLICT_STATUS, 'conflict'],
    [400, 'rejected'],
    [403, 'rejected'],
    [404, 'rejected'],
    [413, 'rejected'],
    [422, 'rejected'],
    [408, 'transient'],
    [429, 'transient'],
    [500, 'transient'],
    [503, 'transient'],
    [302, 'transient'],
  ])('classifies %i as %s', (status, kind) => {
    expect(classifyHttpFailure(status)).toBe(kind);
  });
});

describe('describeFailure', () => {
  it('includes the server code when there is one', () => {
    expect(describeFailure(422, 'HPP_EVENTO_MODIFICADO')).toBe('HTTP 422: HPP_EVENTO_MODIFICADO');
    expect(describeFailure(500, null)).toBe('HTTP 500');
  });

  it('caps the reason at 200 characters', () => {
    expect(describeFailure(400, 'x'.repeat(500))).toHaveLength(200);
  });
});

describe('attentionSyncPath', () => {
  it('builds the route of the attention', () => {
    expect(attentionSyncPath('a0000001-0000-4000-8000-000000000001')).toBe(
      '/hpp/atenciones/a0000001-0000-4000-8000-000000000001',
    );
  });
});

describe('parseRetryAfterSeconds', () => {
  it.each([
    ['30', 30],
    [' 7 ', 7],
    ['0', 0],
  ])('reads %p as %p seconds', (value, expected) => {
    expect(parseRetryAfterSeconds(value)).toBe(expected);
  });

  it.each([null, undefined, '', '-3', '1.5', 'abc', 'Wed, 21 Oct 2026 07:28:00 GMT', '99999999'])(
    'ignores %p',
    (value) => {
      expect(parseRetryAfterSeconds(value)).toBeNull();
    },
  );
});

describe('errorCodeOf', () => {
  it('reads the code only when it looks like an identifier', () => {
    expect(errorCodeOf({ error: { codigo: 'HPP_VERSION_CONFLICTO' } })).toBe(
      'HPP_VERSION_CONFLICTO',
    );
    expect(errorCodeOf({ error: { codigo: 'lo que sea, con texto libre' } })).toBeNull();
    expect(errorCodeOf({ error: null })).toBeNull();
    expect(errorCodeOf('texto')).toBeNull();
    expect(errorCodeOf(null)).toBeNull();
  });
});

// Cada caso del contrato compartido con el backend debe clasificarse como lo dice la guía de la app.
const EXPECTED_KIND: Readonly<Record<string, string>> = {
  crear_201: 'sent',
  repetir_200: 'sent',
  actualizar_200: 'sent',
  conflicto_409: 'conflict',
  cuerpo_invalido_400: 'rejected',
  clave_invalida_400: 'rejected',
  identificador_400: 'rejected',
  sin_api_key_401: 'unauthorized',
  sin_token_401: 'unauthorized',
  sin_permiso_403: 'rejected',
  atencion_ajena_403: 'rejected',
  cuerpo_grande_413: 'rejected',
  tipo_contenido_415: 'rejected',
  evento_modificado_422: 'rejected',
  clave_reutilizada_422: 'rejected',
  // HU-02: datos básicos de la paciente con su auditoría (contrato v2).
  datos_basicos_200: 'sent',
  peso_invalido_400: 'rejected',
  auditoria_modificada_422: 'rejected',
  medicion_200: 'sent',
  medicion_minima_200: 'sent',
  medicion_invalida_400: 'rejected',
  medicion_techo_400: 'rejected',
  medicion_modificada_422: 'rejected',
  // HU-11: activación del equipo con el texto del líder (contrato v4).
  activacion_200: 'sent',
  activacion_invalida_400: 'rejected',
  activacion_modificada_422: 'rejected',
  // HU-13: contactos con el Hospital Padrino (contrato v5).
  contacto_200: 'sent',
  contacto_invalido_400: 'rejected',
  contacto_modificado_422: 'rejected',
  // HU-14: pasos A-B-C y medicamentos de P-08 con sus anulaciones (contrato v6).
  actuacion_200: 'sent',
  actuacion_invalida_400: 'rejected',
  actuacion_anulacion_invalida_400: 'rejected',
  actuacion_modificada_422: 'rejected',
  limite_429: 'transient',
  base_no_disponible_503: 'transient',
};

describe('classifyResponse against the shared contract', () => {
  it('knows the expected class of every case in the fixture', () => {
    expect(
      loadContract()
        .casos.map((item) => item.id)
        .sort(),
    ).toEqual(Object.keys(EXPECTED_KIND).sort());
  });

  it.each(Object.entries(EXPECTED_KIND))('classifies %s as %s', (id, kind) => {
    const { respuesta } = contractCase(id);
    const retryAfter = respuesta.cabeceras?.['retry-after'];
    const outcome = classifyResponse({
      status: respuesta.estado,
      data: respuesta.cuerpo,
      retryAfter: retryAfter === WILDCARD ? '31' : retryAfter,
    });
    expect(outcome.kind).toBe(kind);
  });

  it('reads the version of a created and of an updated attention', () => {
    expect(
      classifyResponse({ status: 201, data: contractCase('crear_201').respuesta.cuerpo }),
    ).toEqual({ kind: 'sent', status: 201, version: 'AAAAAAAAAAE=' });
    expect(
      classifyResponse({ status: 200, data: contractCase('actualizar_200').respuesta.cuerpo }),
    ).toEqual({ kind: 'sent', status: 200, version: 'AAAAAAAAAAI=' });
  });

  it('keeps the server version and a summary of the conflict without adopting anything', () => {
    const { respuesta } = contractCase('conflicto_409');
    expect(classifyResponse({ status: 409, data: respuesta.cuerpo })).toEqual({
      kind: 'conflict',
      server: {
        serverVersion: 'AAAAAAAAAAI=',
        summary: '{"eventos":1,"estados":2,"cerrada":true}',
      },
    });
  });

  it('still reports a conflict when the body of a 409 is not well formed', () => {
    expect(classifyResponse({ status: 409, data: 'texto' })).toEqual({
      kind: 'conflict',
      server: { serverVersion: null, summary: null },
    });
  });

  it('repeats the same send when another write collided at the server (409 without data)', () => {
    expect(
      classifyResponse({
        status: 409,
        data: {
          message: 'x',
          error: { codigo: 'HPP_CONFLICTO_ESCRITURA', detalles: [] },
          code: 409,
          data: null,
        },
      }),
    ).toEqual({
      kind: 'transient',
      reason: 'HTTP 409: HPP_CONFLICTO_ESCRITURA',
      retryAfterSeconds: null,
    });
  });

  it('passes the Retry-After of a temporary failure and ignores it elsewhere', () => {
    const body = contractCase('base_no_disponible_503').respuesta.cuerpo;
    expect(classifyResponse({ status: 503, data: body, retryAfter: '34' })).toEqual({
      kind: 'transient',
      reason: 'HTTP 503: BASE_NO_DISPONIBLE',
      retryAfterSeconds: 34,
    });
    expect(classifyResponse({ status: 503, data: body })).toMatchObject({
      retryAfterSeconds: null,
    });
    expect(classifyResponse({ status: 422, data: body, retryAfter: '34' }).kind).toBe('rejected');
  });

  it.each([
    ['an HTML page with 200 (captive portal)', 200, '<html>login</html>'],
    ['a 200 without a version', 200, { message: 'x', error: null, code: 0, data: {} }],
    [
      'a 200 with an estado other than APLICADA',
      200,
      {
        message: 'x',
        error: null,
        code: 0,
        data: { version: 'AAAAAAAAAAE=', estado: 'CONFLICTO' },
      },
    ],
    [
      'a 200 with a malformed version',
      200,
      { message: 'x', error: null, code: 0, data: { version: 'zz', estado: 'APLICADA' } },
    ],
    ['a 204', 204, null],
    [
      'a 202',
      202,
      { message: 'x', error: null, code: 0, data: { version: 'AAAAAAAAAAE=', estado: 'APLICADA' } },
    ],
  ])('never counts %s as sent', (_label, status, data) => {
    expect(classifyResponse({ status, data })).toEqual({
      kind: 'transient',
      reason: status === 200 ? 'invalid-response' : `HTTP ${status}`,
      retryAfterSeconds: null,
    });
  });
});
