/**
 * Tests for the safe logger: only allow-listed technical fields reach the
 * sink, and a synthetic clinical payload never shows up in the output.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { createAppError } from '../../../src/core/errors/app-error';
import {
  ALLOWED_LOG_FIELDS,
  createSafeLogger,
  errorFields,
  toSafeFields,
} from '../../../src/core/errors/safe-log';

const CLINICAL_TEXT = 'Paciente Maria Perez CC 1234567 sangrado 1200 ml';

describe('toSafeFields', () => {
  it('keeps allow-listed technical fields and drops everything else', () => {
    expect(
      toSafeFields({
        code: 'storage',
        component: 'outbox',
        operation: 'save',
        durationMs: 42,
        status: 503,
        attempts: 3,
        payload: { sangrado: 1200 },
        token: 'abc',
        message: CLINICAL_TEXT,
      }),
    ).toEqual({
      code: 'storage',
      component: 'outbox',
      operation: 'save',
      durationMs: 42,
      status: 503,
      attempts: 3,
    });
  });

  it('drops allowed fields whose value is free text, not a technical token', () => {
    expect(toSafeFields({ code: CLINICAL_TEXT, component: 'a b', durationMs: Number.NaN })).toEqual(
      {},
    );
    expect(toSafeFields({ code: 'x'.repeat(65), status: Infinity })).toEqual({});
  });

  it('declares the allow-list explicitly', () => {
    expect([...ALLOWED_LOG_FIELDS]).toEqual([
      'code',
      'component',
      'operation',
      'durationMs',
      'status',
      'attempts',
    ]);
  });
});

describe('errorFields', () => {
  it('takes only the stable code of an application error', () => {
    expect(errorFields(createAppError('storage', CLINICAL_TEXT, 500, 'SRV-9'))).toEqual({
      code: 'storage',
    });
  });

  it('reports unknown for anything that is not an application error', () => {
    expect(errorFields(new Error(CLINICAL_TEXT))).toEqual({ code: 'unknown' });
    expect(errorFields('texto')).toEqual({ code: 'unknown' });
  });
});

describe('createSafeLogger', () => {
  it('never writes the message of a storage error carrying clinical data', () => {
    const lines: string[] = [];
    const logger = createSafeLogger((line) => lines.push(line));
    logger.storageFailure('outbox', createAppError('storage', CLINICAL_TEXT), 12);
    logger.error({ code: 'sync', payload: CLINICAL_TEXT, authorization: 'Bearer abc.def' });
    const output = lines.join('\n');
    expect(JSON.parse(lines[0] ?? '{}')).toEqual({
      level: 'error',
      code: 'storage',
      component: 'outbox',
      durationMs: 12,
    });
    expect(output).not.toContain('Maria');
    expect(output).not.toContain('1234567');
    expect(output).not.toContain('Bearer');
    expect(output).not.toContain('sangrado');
  });

  it('does not break the operation when the sink throws', () => {
    const logger = createSafeLogger(() => {
      throw new Error('sin destino');
    });
    expect(() => logger.error({ code: 'storage' })).not.toThrow();
  });
});
