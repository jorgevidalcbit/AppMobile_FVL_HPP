/**
 * Tests for the SQLite storage of the stopwatch device state (HU-12): milestones delivered once with
 * the instant of the first delivery, the timer that keeps what another write does not own (the last
 * instant seen and the notice of the permission are independent), the clock changes in order, and the
 * device settings that are overwritten by key.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { createSqliteMilestoneRepository } from '../../../../src/features/atencion/infrastructure/sqlite-milestone-repository';
import { recordsFor, setupAttentionStore } from '../../../support/attention-fixtures';

const setup = async () => {
  const s = setupAttentionStore();
  const records = recordsFor({ n: 1 });
  await s.save(records);
  return {
    s,
    attentionId: records.attention.attentionId,
    repository: createSqliteMilestoneRepository(),
    write: s.services.unitOfWork.run,
    reader: s.services.reader,
  };
};

describe('milestones delivered', () => {
  it('is empty at the start and lists the delivered minutes in order', async () => {
    const { attentionId, repository, write, reader } = await setup();
    expect(await repository.deliveredOf(await reader(), attentionId)).toEqual([]);
    await write((tx) => repository.markDelivered(tx, attentionId, [15, 5, 10], 100));
    expect(await repository.deliveredOf(await reader(), attentionId)).toEqual([5, 10, 15]);
  });

  it('keeps the instant of the first delivery when a minute is marked again', async () => {
    const { s, attentionId, repository, write, reader } = await setup();
    await write((tx) => repository.markDelivered(tx, attentionId, [5], 100));
    await write((tx) => repository.markDelivered(tx, attentionId, [5, 10], 900));
    expect(await repository.deliveredOf(await reader(), attentionId)).toEqual([5, 10]);
    const rows = await (
      await s.services.reader()
    ).query<{ minute: number; delivered_at: number }>(
      'SELECT minute, delivered_at FROM attention_milestone ORDER BY minute',
    );
    expect(rows).toEqual([
      { minute: 5, delivered_at: 100 },
      { minute: 10, delivered_at: 900 },
    ]);
  });

  it('does nothing for an empty list', async () => {
    const { attentionId, repository, write, reader } = await setup();
    await write((tx) => repository.markDelivered(tx, attentionId, [], 100));
    expect(await repository.deliveredOf(await reader(), attentionId)).toEqual([]);
  });
});

describe('timer of the attention', () => {
  it('is null until something is written', async () => {
    const { attentionId, repository, reader } = await setup();
    expect(await repository.timerOf(await reader(), attentionId)).toBeNull();
  });

  it('keeps the last seen instant and the notice of the permission apart', async () => {
    const { attentionId, repository, write, reader } = await setup();
    await write((tx) => repository.touch(tx, attentionId, 1_000));
    expect(await repository.timerOf(await reader(), attentionId)).toEqual({
      attentionId,
      lastSeenAt: 1_000,
      permissionNoticeAt: null,
    });
    await write((tx) => repository.markPermissionNotice(tx, attentionId, 2_000));
    await write((tx) => repository.touch(tx, attentionId, 3_000));
    expect(await repository.timerOf(await reader(), attentionId)).toEqual({
      attentionId,
      lastSeenAt: 3_000,
      permissionNoticeAt: 2_000,
    });
  });

  it('can start with the notice of the permission before anything was seen', async () => {
    const { attentionId, repository, write, reader } = await setup();
    await write((tx) => repository.markPermissionNotice(tx, attentionId, 2_000));
    expect(await repository.timerOf(await reader(), attentionId)).toEqual({
      attentionId,
      lastSeenAt: null,
      permissionNoticeAt: 2_000,
    });
  });
});

describe('clock changes', () => {
  it('lists them by instant', async () => {
    const { attentionId, repository, write, reader } = await setup();
    await write((tx) =>
      repository.recordClockChange(tx, 'c2', {
        attentionId,
        detectedAt: 500,
        shiftMs: -60_000,
        source: 'REOPEN',
      }),
    );
    await write((tx) =>
      repository.recordClockChange(tx, 'c1', {
        attentionId,
        detectedAt: 100,
        shiftMs: 600_000,
        source: 'RUNTIME',
      }),
    );
    expect(await repository.clockChangesOf(await reader(), attentionId)).toEqual([
      { attentionId, detectedAt: 100, shiftMs: 600_000, source: 'RUNTIME' },
      { attentionId, detectedAt: 500, shiftMs: -60_000, source: 'REOPEN' },
    ]);
  });

  it('is empty for an attention without changes', async () => {
    const { attentionId, repository, reader } = await setup();
    expect(await repository.clockChangesOf(await reader(), attentionId)).toEqual([]);
  });
});

describe('device settings', () => {
  it('is null for an unknown key and overwrites a known one', async () => {
    const { repository, write, reader } = await setup();
    expect(await repository.settingOf(await reader(), 'alert_preferences')).toBeNull();
    await write((tx) => repository.saveSetting(tx, 'alert_preferences', '{"sound":true}'));
    await write((tx) => repository.saveSetting(tx, 'alert_preferences', '{"sound":false}'));
    expect(await repository.settingOf(await reader(), 'alert_preferences')).toBe('{"sound":false}');
  });
});
