/**
 * Tests for the sync wiring of the offline composition: the default attention
 * handler through the services, the manual retry of failed operations and the
 * conflict count the visible status publishes.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { createEntitySyncHandlers } from '../../../../src/features/offline/infrastructure/entity-sync-handlers';
import { createFakeHppServer } from '../../../support/fake-hpp-server';
import { createTestOffline } from '../../../support/offline-fakes';
import { bodyFor } from '../../../support/sync-setup';

const ATTENTION_SQL = `INSERT INTO attention (attention_id, visit_id, user_id, opened_at, opened_offset_min, visit_state, current_step)
  VALUES ('a1', 'visit-a1', 'u1', 1000, -300, 'OPEN', 'P01')`;

const saveAttention = async (offline: ReturnType<typeof createTestOffline>, revision: number) => {
  const { services } = offline;
  await services.unitOfWork.run(async (tx) => {
    if (revision === 1) {
      await tx.exec(ATTENTION_SQL);
    }
    await tx.exec('UPDATE attention SET local_revision = ? WHERE attention_id = ?', [
      revision,
      'a1',
    ]);
    await services.recordChange(tx, {
      entity: 'hpp-attention',
      attentionId: 'a1',
      operation: revision === 1 ? 'create' : 'update',
      payload: bodyFor('a1', revision),
      payloadRevision: revision,
      fingerprint: `fp-${revision}`,
    });
  });
};

const attentionRow = async (offline: ReturnType<typeof createTestOffline>) =>
  (await offline.services.readDatabase()).first<{
    server_version: string | null;
    synced_revision: number;
    conflict_server_version: string | null;
  }>(
    'SELECT server_version, synced_revision, conflict_server_version FROM attention WHERE attention_id = ?',
    ['a1'],
  );

describe('createOfflineServices: attention sync', () => {
  it('sends the saved attention with the default handler and records what the server confirmed', async () => {
    const offline = createTestOffline({ handlers: createEntitySyncHandlers });
    const server = createFakeHppServer();
    await saveAttention(offline, 1);

    const result = await offline.services.sync({
      transport: server.transport,
      onUnauthorized: jest.fn(),
    });
    expect(result).toMatchObject({ sent: 1, failed: 0, conflicts: 0, stoppedBy: 'empty' });
    expect(await attentionRow(offline)).toEqual({
      server_version: 'AAAAAAAAAAE=',
      synced_revision: 1,
      conflict_server_version: null,
    });
    expect(offline.services.currentStatus()).toMatchObject({ pending: 0, failed: 0, conflict: 0 });
  });

  it('publishes the conflict count and keeps the attention', async () => {
    const offline = createTestOffline({ handlers: createEntitySyncHandlers });
    const server = createFakeHppServer();
    server.editFromAnotherDevice('a1');
    await saveAttention(offline, 1);

    const result = await offline.services.sync({
      transport: server.transport,
      onUnauthorized: jest.fn(),
    });
    expect(result).toMatchObject({ sent: 0, conflicts: 1 });
    expect(offline.services.currentStatus()).toMatchObject({ pending: 0, conflict: 1 });
    expect((await attentionRow(offline))?.conflict_server_version).toBe('AAAAAAAAAAE=');
  });

  it('retries the failed operations, publishes the new status and sends them with the same key', async () => {
    const offline = createTestOffline({ handlers: createEntitySyncHandlers });
    const server = createFakeHppServer();
    await saveAttention(offline, 1);
    server.script('rejected');
    await offline.services.sync({ transport: server.transport, onUnauthorized: jest.fn() });
    expect(offline.services.currentStatus()).toMatchObject({ failed: 1, pending: 0 });

    expect(await offline.services.retryFailed()).toBe(1);
    expect(offline.services.currentStatus()).toMatchObject({ failed: 0, pending: 1 });
    await offline.services.sync({ transport: server.transport, onUnauthorized: jest.fn() });
    expect(server.calls[1]?.key).toBe(server.calls[0]?.key);
    expect(offline.services.currentStatus()).toMatchObject({ failed: 0, pending: 0 });
  });

  it('retries only the given attention', async () => {
    const offline = createTestOffline({ handlers: createEntitySyncHandlers });
    const server = createFakeHppServer();
    await saveAttention(offline, 1);
    server.script('rejected');
    await offline.services.sync({ transport: server.transport, onUnauthorized: jest.fn() });
    expect(await offline.services.retryFailed('another-attention')).toBe(0);
    expect(offline.services.currentStatus()).toMatchObject({ failed: 1 });
  });
});

describe('createOfflineServices: visible sync state', () => {
  const stateOf = (offline: ReturnType<typeof createTestOffline>, requiresReauth = false) =>
    offline.services.syncStateOf('a1', requiresReauth);

  it('goes from saved to pending, synced, error and conflict as the queue moves', async () => {
    const offline = createTestOffline({ handlers: createEntitySyncHandlers });
    expect(await stateOf(offline)).toBeNull();

    await saveAttention(offline, 1);
    expect(await stateOf(offline)).toBe('saved');
    // Con la sesión vencida, lo guardado queda pendiente de que se vuelva a ingresar.
    expect(await stateOf(offline, true)).toBe('pending');

    const server = createFakeHppServer();
    server.script('network');
    await offline.services.sync({ transport: server.transport, onUnauthorized: jest.fn() });
    expect(await stateOf(offline)).toBe('pending');

    await offline.services.sync({ transport: server.transport, onUnauthorized: jest.fn() });
    expect(await stateOf(offline)).toBe('synced');

    await saveAttention(offline, 2);
    server.script('rejected');
    await offline.services.sync({ transport: server.transport, onUnauthorized: jest.fn() });
    expect(await stateOf(offline)).toBe('error');

    server.editFromAnotherDevice('a1');
    await offline.services.retryFailed();
    await offline.services.sync({ transport: server.transport, onUnauthorized: jest.fn() });
    expect(await stateOf(offline)).toBe('conflict');
  });
});
