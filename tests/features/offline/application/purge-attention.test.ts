/**
 * Tests for local deletion after confirmation (F5): an attention goes away only
 * when its visit is closed, the server confirmed the latest local revision,
 * nothing of it remains in the queue and it has no conflict.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  createAttentionPurger,
  isPurgeable,
} from '../../../../src/features/offline/application/purge-attention';
import type { AttentionSyncRow } from '../../../../src/features/offline/application/attention-sync-store';
import { setupSync } from '../../../support/sync-setup';

// La visita cerrada exige la hora de cierre y su desfase.
const CLOSED = { visit_state: 'CLOSED', closed_at: 9_000, closed_offset_min: -300 } as const;

const row = (overrides: Partial<AttentionSyncRow> = {}): AttentionSyncRow => ({
  attentionId: 'a1',
  visitState: 'CLOSED',
  localRevision: 3,
  syncedRevision: 3,
  serverVersion: 'AAAAAAAAAAM=',
  hasConflict: false,
  ...overrides,
});

describe('isPurgeable', () => {
  it('accepts a closed, confirmed attention with nothing left in the queue and no conflict', () => {
    expect(isPurgeable(row(), 0)).toBe(true);
  });

  it.each([
    ['open', row({ visitState: 'OPEN' }), 0],
    ['paused', row({ visitState: 'PAUSED' }), 0],
    ['resumed', row({ visitState: 'RESUMED' }), 0],
    ['with a revision the server has not confirmed', row({ syncedRevision: 2 }), 0],
    ['with operations left in the queue', row(), 1],
    ['with a conflict', row({ hasConflict: true }), 0],
  ] as const)('refuses an attention %s', (_label, attention, remaining) => {
    expect(isPurgeable(attention, remaining)).toBe(false);
  });
});

describe('createAttentionPurger', () => {
  const purge = async (s: Awaited<ReturnType<typeof setupSync>>) =>
    s.unitOfWork.run((tx) =>
      createAttentionPurger({ outbox: s.outbox, attentions: s.syncStore }).purgeIfEligible(
        tx,
        'a1',
      ),
    );

  it('deletes the attention when every condition holds', async () => {
    const s = await setupSync({
      attentions: [{ id: 'a1', overrides: { ...CLOSED, local_revision: 2, synced_revision: 2 } }],
    });
    expect(await purge(s)).toBe(true);
    expect(await s.attention('a1')).toBeNull();
  });

  it('never deletes an open attention, even if everything was confirmed', async () => {
    const s = await setupSync({
      attentions: [{ id: 'a1', overrides: { local_revision: 2, synced_revision: 2 } }],
    });
    expect(await purge(s)).toBe(false);
    expect(await s.attention('a1')).not.toBeNull();
  });

  it('keeps a closed attention that still has an operation in the queue', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    await s.close('a1');
    await s.database.run('UPDATE attention SET synced_revision = 1 WHERE attention_id = ?', ['a1']);
    expect(await purge(s)).toBe(false);
    expect(await s.attention('a1')).not.toBeNull();
  });

  it('keeps a closed attention with a conflict', async () => {
    const s = await setupSync({
      attentions: [
        {
          id: 'a1',
          overrides: {
            ...CLOSED,
            local_revision: 1,
            synced_revision: 1,
            conflict_server_version: 'AAAAAAAAAAI=',
          },
        },
      ],
    });
    expect(await purge(s)).toBe(false);
  });

  it('answers false for an attention that does not exist', async () => {
    const s = await setupSync({ attentions: [] });
    expect(await purge(s)).toBe(false);
  });
});
