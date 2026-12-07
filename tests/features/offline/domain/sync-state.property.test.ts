/**
 * Property tests (PBT-01) for the visible sync state: the function is total
 * and respects the precedence conflict > error > synced > saved > pending.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import { OUTBOX_ENTRY_STATUSES } from '../../../../src/features/offline/domain/outbox-entry';
import {
  isSyncVisibleState,
  syncStateOf,
  type SyncStateOperation,
} from '../../../../src/features/offline/domain/sync-state';

const operation = fc.record({
  status: fc.constantFrom(...OUTBOX_ENTRY_STATUSES),
  lastAttemptAt: fc.option(fc.integer({ min: 0, max: 2_000_000_000_000 }), { nil: null }),
});
const operations = fc.array(operation, { maxLength: 6 });
const attention = fc
  .tuple(fc.integer({ min: 1, max: 50 }), fc.integer({ min: 0, max: 50 }))
  .map(([local, synced]) => ({ localRevision: local, syncedRevision: Math.min(synced, local) }));

const withStatus = (ops: readonly SyncStateOperation[], status: string): boolean =>
  ops.some((item) => item.status === status);

describe('syncStateOf', () => {
  it('is total: always returns one of the five states', async () => {
    await fc.assert(
      fc.property(attention, operations, fc.boolean(), (a, ops, reauth) => {
        expect(isSyncVisibleState(syncStateOf(a, ops, reauth))).toBe(true);
      }),
    );
  });

  it('puts conflict above everything else', async () => {
    await fc.assert(
      fc.property(attention, operations, fc.boolean(), (a, ops, reauth) => {
        const withConflict = [...ops, { status: 'conflict' as const, lastAttemptAt: 1 }];
        expect(syncStateOf(a, withConflict, reauth)).toBe('conflict');
      }),
    );
  });

  it('puts error above synced, saved and pending when there is no conflict', async () => {
    await fc.assert(
      fc.property(attention, operations, fc.boolean(), (a, ops, reauth) => {
        const noConflict = ops.filter((item) => item.status !== 'conflict');
        const withFailed = [...noConflict, { status: 'failed' as const, lastAttemptAt: 1 }];
        expect(syncStateOf(a, withFailed, reauth)).toBe('error');
      }),
    );
  });

  it('is synced exactly when nothing is queued and the revisions match', async () => {
    await fc.assert(
      fc.property(attention, operations, fc.boolean(), (a, ops, reauth) => {
        const state = syncStateOf(a, ops, reauth);
        const clean = !withStatus(ops, 'conflict') && !withStatus(ops, 'failed');
        const expected = clean && ops.length === 0 && a.syncedRevision === a.localRevision;
        expect(state === 'synced').toBe(expected);
      }),
    );
  });

  it('is saved only for queued operations never offered, without reauthentication', async () => {
    await fc.assert(
      fc.property(attention, operations, fc.boolean(), (a, ops, reauth) => {
        if (syncStateOf(a, ops, reauth) === 'saved') {
          expect(reauth).toBe(false);
          expect(ops.length).toBeGreaterThan(0);
          expect(ops.every((item) => item.lastAttemptAt === null)).toBe(true);
        }
      }),
    );
  });

  it('shows pending when the session needs reauthentication and something is queued', async () => {
    await fc.assert(
      fc.property(attention, (a) => {
        const queued = [{ status: 'pending' as const, lastAttemptAt: null }];
        expect(syncStateOf(a, queued, true)).toBe('pending');
        expect(syncStateOf(a, queued, false)).toBe('saved');
      }),
    );
  });
});
