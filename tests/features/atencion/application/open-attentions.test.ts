/**
 * Tests for the list of open attentions of the home screen: only the user's open attentions, the
 * most recent first, with code, level and start time.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { listOpenAttentions } from '../../../../src/features/atencion/application/open-attentions';
import { attentionCodeOf } from '../../../../src/features/atencion/domain';
import { recordsFor, setupAttentionStore } from '../../../support/attention-fixtures';

const list = (s: ReturnType<typeof setupAttentionStore>) =>
  listOpenAttentions({ repository: s.repository, reader: s.reader });

describe('listOpenAttentions', () => {
  it('is empty when the user has no attention', async () => {
    const s = setupAttentionStore();
    expect(await list(s)('user-1')).toEqual([]);
  });

  it('gives code, level and start time of each open attention, the newest first', async () => {
    const s = setupAttentionStore();
    const older = recordsFor({ n: 1, openedAt: 100, complexity: 'LOW' });
    const newer = recordsFor({ n: 2, openedAt: 300, complexity: 'MEDIUM_HIGH' });
    await s.save(older);
    await s.save(newer);
    expect(await list(s)('user-1')).toEqual([
      {
        attentionId: newer.attention.attentionId,
        code: attentionCodeOf(newer.attention.attentionId),
        level: 'MEDIUM_HIGH',
        openedAt: 300,
        openedOffsetMin: -300,
      },
      {
        attentionId: older.attention.attentionId,
        code: attentionCodeOf(older.attention.attentionId),
        level: 'LOW',
        openedAt: 100,
        openedOffsetMin: -300,
      },
    ]);
  });

  it('leaves out closed attentions and those of another user', async () => {
    const s = setupAttentionStore();
    await s.save(recordsFor({ n: 1, openedAt: 100 }));
    await s.save(recordsFor({ n: 2, userId: 'otra', openedAt: 200 }));
    const closed = recordsFor({ n: 3, openedAt: 300 });
    await s.save({
      ...closed,
      attention: {
        ...closed.attention,
        visitState: 'CLOSED',
        closedAt: 400,
        closedOffsetMin: -300,
      },
    });
    const result = await list(s)('user-1');
    expect(result.map((item) => item.code)).toEqual([
      attentionCodeOf(recordsFor({ n: 1 }).attention.attentionId),
    ]);
  });

  it('respects the limit', async () => {
    const s = setupAttentionStore();
    for (const n of [1, 2, 3]) {
      await s.save(recordsFor({ n, openedAt: n * 100 }));
    }
    expect(await list(s)('user-1', 2)).toHaveLength(2);
  });

  it('has no identity of the patient in what it returns', async () => {
    const s = setupAttentionStore();
    await s.save(recordsFor({ n: 1 }));
    const [item] = await list(s)('user-1');
    expect(Object.keys(item ?? {}).sort()).toEqual(
      ['attentionId', 'code', 'level', 'openedAt', 'openedOffsetMin'].sort(),
    );
  });
});
