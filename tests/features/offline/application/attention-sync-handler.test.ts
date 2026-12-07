/**
 * Tests for the attention sync handler: it turns the operation saved in the
 * queue into the PUT request, adding the version the app knew at the moment of
 * sending (outside the fingerprint) and refusing anything that is not a saved
 * attention body.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { OutboxEntry } from '../../../../src/features/offline/domain/outbox-entry';
import { createAttentionSyncHandler } from '../../../../src/features/offline/infrastructure/attention-sync-handler';
import { bodyFor, setupSync } from '../../../support/sync-setup';

const V1 = 'AAAAAAAAAAE=';

const handlerOf = async (overrides: Record<string, string | number | null> = {}) => {
  const s = await setupSync({ attentions: [{ id: 'a1', overrides }] });
  const handler = createAttentionSyncHandler({
    reader: async () => ({
      query: (sql, params) => s.database.all(sql, params),
      first: (sql, params) => s.database.first(sql, params),
    }),
    attentions: s.syncStore,
  });
  await s.save('a1', 1);
  const [entry] = await s.entries('a1');
  if (!entry) {
    throw new Error('no entry');
  }
  return { s, handler, entry };
};

describe('createAttentionSyncHandler', () => {
  it('builds the PUT of the attention with the saved body and no version for a first send', async () => {
    const { handler, entry } = await handlerOf();
    expect(handler.entity).toBe('hpp-attention');
    expect(await handler.toRequest(entry)).toEqual({
      method: 'PUT',
      path: '/hpp/atenciones/a1',
      body: { versionBase: null, atencion: bodyFor('a1', 1).atencion },
    });
  });

  it('sends the version the app knew at the moment of sending, not the one at the moment of saving', async () => {
    const { s, handler, entry } = await handlerOf();
    await s.database.run('UPDATE attention SET server_version = ? WHERE attention_id = ?', [
      V1,
      'a1',
    ]);
    expect(await handler.toRequest(entry)).toMatchObject({ body: { versionBase: V1 } });
  });

  it('keeps the body of the operation untouched when the version changes', async () => {
    const { s, handler, entry } = await handlerOf();
    const first = await handler.toRequest(entry);
    await s.database.run('UPDATE attention SET server_version = ? WHERE attention_id = ?', [
      V1,
      'a1',
    ]);
    const second = await handler.toRequest(entry);
    expect((second.body as { atencion: unknown }).atencion).toEqual(
      (first.body as { atencion: unknown }).atencion,
    );
  });

  it('refuses an operation that is not of an attention', async () => {
    const { handler, entry } = await handlerOf();
    const notAttention: OutboxEntry = { ...entry, attentionId: null };
    await expect(handler.toRequest(notAttention)).rejects.toThrow();
  });

  it.each([
    ['null', null],
    ['text', 'hola'],
    ['without attention', {}],
    ['of another attention', { atencion: { episodioId: 'a2', estados: [], eventos: [] } }],
    ['without events', { atencion: { episodioId: 'a1', estados: [] } }],
  ] as const)('refuses a saved body that is %s', async (_label, payload) => {
    const { handler, entry } = await handlerOf();
    await expect(handler.toRequest({ ...entry, payload })).rejects.toThrow();
  });
});
