/**
 * Property test of the deletion rule: whatever combination of visit state,
 * revisions, queue and conflict, an attention is purgeable if and only if all
 * four conditions hold. In particular, an open attention is never purgeable.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import * as fc from 'fast-check';

import { isPurgeable } from '../../../../src/features/offline/application/purge-attention';
import type { AttentionSyncRow } from '../../../../src/features/offline/application/attention-sync-store';

const attentionArb = fc.record({
  attentionId: fc.constant('a1'),
  visitState: fc.constantFrom('OPEN', 'PAUSED', 'RESUMED', 'CLOSED'),
  localRevision: fc.integer({ min: 1, max: 50 }),
  syncedRevision: fc.integer({ min: 0, max: 50 }),
  serverVersion: fc.option(fc.constant('AAAAAAAAAAE='), { nil: null }),
  hasConflict: fc.boolean(),
});

describe('isPurgeable (property)', () => {
  it('holds exactly when the visit is closed, the revision is confirmed, the queue is empty and there is no conflict', async () => {
    await fc.assert(
      fc.property(
        attentionArb,
        fc.integer({ min: 0, max: 4 }),
        (attention: AttentionSyncRow, remaining) => {
          const expected =
            attention.visitState === 'CLOSED' &&
            attention.syncedRevision === attention.localRevision &&
            remaining === 0 &&
            !attention.hasConflict;
          expect(isPurgeable(attention, remaining)).toBe(expected);
        },
      ),
    );
  });

  it('never purges an attention whose visit is not closed', async () => {
    await fc.assert(
      fc.property(
        attentionArb,
        fc.constantFrom('OPEN', 'PAUSED', 'RESUMED'),
        fc.integer({ min: 0, max: 4 }),
        (attention: AttentionSyncRow, visitState, remaining) => {
          expect(isPurgeable({ ...attention, visitState }, remaining)).toBe(false);
        },
      ),
    );
  });

  it('never purges when the server has not confirmed the latest local revision', async () => {
    await fc.assert(
      fc.property(
        attentionArb,
        fc.integer({ min: 1, max: 10 }),
        (attention: AttentionSyncRow, gap) => {
          const behind = { ...attention, syncedRevision: attention.localRevision - gap };
          expect(isPurgeable(behind, 0)).toBe(false);
        },
      ),
    );
  });
});
