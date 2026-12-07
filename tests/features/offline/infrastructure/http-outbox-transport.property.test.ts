/**
 * Property tests of the response classifier: whatever the server (or whatever
 * stands between the app and the server) answers, the result is exactly one of
 * the known classes, and an operation is only taken as received with a 200 or
 * 201 that carries a valid version.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import * as fc from 'fast-check';

import {
  classifyResponse,
  isServerVersion,
  type SendOutcome,
} from '../../../../src/features/offline/domain/sync-contract';

const KINDS: readonly SendOutcome['kind'][] = [
  'sent',
  'network',
  'unauthorized',
  'conflict',
  'rejected',
  'transient',
];

const validBody = (version: string) => ({
  error: null,
  code: 0,
  data: { estado: 'APLICADA', version },
});

const statusArb = fc.integer({ min: 100, max: 599 });
const retryAfterArb = fc.option(fc.string(), { nil: undefined });

describe('classifyResponse (property)', () => {
  it('always answers one known class, whatever the status, body and header', async () => {
    await fc.assert(
      fc.property(statusArb, fc.anything(), retryAfterArb, (status, data, retryAfter) => {
        const outcome = classifyResponse({ status, data, retryAfter });
        expect(KINDS).toContain(outcome.kind);
      }),
    );
  });

  it('takes an operation as received only with 200 or 201 and a valid version', async () => {
    await fc.assert(
      fc.property(statusArb, fc.anything(), (status, data) => {
        const outcome = classifyResponse({ status, data });
        if (outcome.kind === 'sent') {
          expect([200, 201]).toContain(status);
          expect(isServerVersion(outcome.version)).toBe(true);
        }
      }),
    );
  });

  it('never takes a 2xx other than 200 or 201 as received', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 202, max: 299 }),
        fc.constantFrom('AAAAAAAAAAE=', 'AAAAAAAAAAM='),
        (status, version) => {
          expect(classifyResponse({ status, data: validBody(version) }).kind).not.toBe('sent');
        },
      ),
    );
  });

  it('decides 4xx and 5xx by status alone, never by the message', async () => {
    await fc.assert(
      fc.property(statusArb, fc.string(), (status, message) => {
        const plain = classifyResponse({ status, data: null });
        const withMessage = classifyResponse({
          status,
          data: { message, error: { mensaje: message } },
        });
        expect(withMessage.kind).toBe(plain.kind);
      }),
    );
  });

  it('keeps every reason stored in the queue short', async () => {
    await fc.assert(
      fc.property(statusArb, fc.string(), (status, codigo) => {
        const outcome = classifyResponse({ status, data: { error: { codigo } } });
        if (outcome.kind === 'rejected' || outcome.kind === 'transient') {
          expect(outcome.reason.length).toBeLessThanOrEqual(200);
        }
      }),
    );
  });

  it('only accepts a Retry-After made of whole seconds', async () => {
    await fc.assert(
      fc.property(fc.string(), (retryAfter) => {
        const outcome = classifyResponse({ status: 503, data: null, retryAfter });
        if (outcome.kind === 'transient' && outcome.retryAfterSeconds !== null) {
          expect(Number.isInteger(outcome.retryAfterSeconds)).toBe(true);
          expect(outcome.retryAfterSeconds).toBeGreaterThanOrEqual(0);
        }
      }),
    );
  });
});
