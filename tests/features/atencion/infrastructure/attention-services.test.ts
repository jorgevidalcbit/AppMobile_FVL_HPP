/**
 * Tests for the composition of the attention services over the SQLite double: it reads the header
 * facts, starts an attention and lists the open ones through the reader, the unit of work and the
 * queue that it receives.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import { createClock } from '../../../../src/core/runtime/clock';
import { createSha256 } from '../../../../src/core/runtime';
import { createAttentionServices } from '../../../../src/features/atencion/infrastructure/attention-services';
import { recordsFor, setupAttentionStore } from '../../../support/attention-fixtures';

const build = (s: ReturnType<typeof setupAttentionStore>) => {
  let next = 0;
  return createAttentionServices({
    reader: s.reader,
    repository: s.repository,
    unitOfWork: s.services.unitOfWork,
    recordChange: s.services.recordChange,
    ids: {
      uuid: () => {
        next += 1;
        return `${next.toString(16).padStart(8, '0')}-0000-4000-8000-00000000000a`;
      },
    },
    clock: createClock(
      () => 2_000,
      () => -300,
    ),
    hasher: createSha256(),
    motor: () => ({ status: 'unavailable', problems: [] }),
  });
};

describe('createAttentionServices', () => {
  it('loads the header facts of a saved attention', async () => {
    const s = setupAttentionStore();
    const records = recordsFor({ n: 1, complexity: 'MEDIUM_HIGH' });
    await s.save(records);
    const facts = await build(s).loadHeaderFacts(records.attention.attentionId);
    expect(facts?.attention.attentionId).toBe(records.attention.attentionId);
    expect(facts?.events[0]).toMatchObject({ complexity: 'MEDIUM_HIGH' });
  });

  it('returns null for an attention that is not on the device', async () => {
    const s = setupAttentionStore();
    expect(await build(s).loadHeaderFacts('a0000099-0000-4000-8000-000000000000')).toBeNull();
  });

  it('starts an attention that the header and the list can read afterwards', async () => {
    const s = setupAttentionStore();
    const services = build(s);
    const result = await services.start({ level: 'LOW', userId: 'user-1' });
    if (!result.ok) throw new Error('should start');
    const facts = await services.loadHeaderFacts(result.attentionId);
    expect(facts?.events[0]).toMatchObject({ complexity: 'LOW' });
    const open = await services.listOpen('user-1');
    expect(open).toEqual([
      expect.objectContaining({ attentionId: result.attentionId, code: result.code, level: 'LOW' }),
    ]);
    expect(await s.services.countPending()).toBe(1);
  });

  it('does not create anything without a level', async () => {
    const s = setupAttentionStore();
    const services = build(s);
    expect(await services.start({ level: null, userId: 'user-1' })).toEqual({
      ok: false,
      error: 'NIVEL_REQUERIDO',
    });
    expect(await services.listOpen('user-1')).toEqual([]);
    expect(await s.services.countPending()).toBe(0);
  });
});
