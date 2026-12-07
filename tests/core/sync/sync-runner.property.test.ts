/**
 * Property test of the sync runner (PBT-01): under any interleaving of
 * requests, time passing and passes finishing, never two passes run at once,
 * an automatic pass never starts less than the minimum interval after the
 * previous one, and an immediate request is never dropped: it starts a pass or
 * leaves one queued for when the running one ends (nothing saved is left unsent).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import {
  createSyncRunner,
  isImmediateReason,
  SYNC_MIN_INTERVAL_MS,
  type SyncReason,
} from '../../../src/core/sync/sync-runner';

type Op =
  | { readonly kind: 'request'; readonly reason: SyncReason }
  | { readonly kind: 'advance'; readonly ms: number }
  | { readonly kind: 'finish' };

const reasonArb = fc.constantFrom<SyncReason>(
  'app-start',
  'app-foreground',
  'network-restored',
  'manual',
  'after-save',
);

const opArb = fc.oneof(
  fc.record({ kind: fc.constant('request' as const), reason: reasonArb }),
  fc.record({ kind: fc.constant('advance' as const), ms: fc.integer({ min: 0, max: 45_000 }) }),
  fc.record({ kind: fc.constant('finish' as const) }),
);

describe('createSyncRunner (property)', () => {
  it('never runs two passes at once and spaces automatic passes by the minimum interval', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(opArb, { maxLength: 40 }), async (ops) => {
        const clock = { now: 0 };
        const gates: (() => void)[] = [];
        let active = 0;
        let lastStart: number | null = null;
        const runner = createSyncRunner({
          now: () => clock.now,
          run: (reason) => {
            active += 1;
            expect(active).toBe(1);
            if (!isImmediateReason(reason) && lastStart !== null) {
              expect(clock.now - lastStart).toBeGreaterThanOrEqual(SYNC_MIN_INTERVAL_MS);
            }
            lastStart = clock.now;
            return new Promise<void>((resolve) => {
              gates.push(() => {
                active -= 1;
                resolve();
              });
            });
          },
        });
        for (const op of ops) {
          if (op.kind === 'request') {
            const wasRunning = runner.isRunning();
            const result = runner.request(op.reason);
            if (isImmediateReason(op.reason)) {
              // Una petición inmediata nunca se pierde: o arranca o queda en cola.
              expect(['started', 'queued']).toContain(result);
              expect(result).toBe(wasRunning ? 'queued' : 'started');
            }
            if (result !== 'throttled') {
              expect(runner.isRunning()).toBe(true);
            }
          } else if (op.kind === 'advance') {
            clock.now += op.ms;
          } else {
            gates.shift()?.();
            await new Promise((resolve) => setTimeout(resolve, 0));
          }
        }
      }),
      { numRuns: 80 },
    );
  });
});
