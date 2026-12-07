/**
 * Tests for the milestone alerts inside the composition of the attention services (HU-12): the
 * services expose the stopwatch alerts, and closing the attention stops the stopwatch and cancels
 * its pending notifications (CA-12.13) exactly once and only when the closing really happened.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { createSha256 } from '../../../../src/core/runtime';
import { createClock } from '../../../../src/core/runtime/clock';
import { createAttentionServices } from '../../../../src/features/atencion/infrastructure/attention-services';
import { CALM } from '../../../support/diagnosis-fixtures';
import { setup, READY, USER, uuidSource } from '../../../support/clinical-flow-setup';
import { createFakeNotifier } from '../../../support/milestone-fakes';
import { completeDraft } from '../../../support/measurement-fixtures';

const START = Date.UTC(2026, 11, 4, 3, 30);

const build = () => {
  const s = setup();
  const notifier = createFakeNotifier();
  const services = createAttentionServices({
    reader: s.services.reader,
    repository: s.repository,
    unitOfWork: s.services.unitOfWork,
    recordChange: s.services.recordChange,
    ids: { uuid: uuidSource() },
    clock: createClock(
      () => START,
      () => -300,
    ),
    hasher: createSha256(),
    motor: () => READY,
    notifier,
    monotonic: () => 0,
  });
  return { s, notifier, services };
};

const openWithMeasurement = async (
  services: ReturnType<typeof build>['services'],
  bleedingMl: number,
): Promise<string> => {
  const started = await services.start({ level: 'LOW', userId: USER });
  if (!started.ok) {
    throw new Error('should start');
  }
  await services.savePatientData({
    attentionId: started.attentionId,
    data: { birthDate: '1994-03-07', weightTenthsKg: 655 },
    userId: USER,
  });
  const confirmed = await services.confirmEvaluation({
    attentionId: started.attentionId,
    userId: USER,
    draft: completeDraft({ ...CALM, bleedingMl }),
    confirmations: {},
  });
  if (!confirmed.ok) {
    throw new Error('should confirm');
  }
  return started.attentionId;
};

describe('attention services · stopwatch alerts (HU-12)', () => {
  it('exposes the milestone alerts with the catalog of the rules', () => {
    const { services } = build();
    expect(services.milestones.catalog().map((milestone) => milestone.minute)).toEqual([
      5, 10, 15, 20, 30,
    ]);
  });

  it('cancels the pending notifications when the attention is closed, and then calls afterSave once (CA-12.13)', async () => {
    const { services, notifier } = build();
    const attentionId = await openWithMeasurement(services, 100);
    await services.milestones.start(attentionId, START);
    expect(notifier.scheduled.get(attentionId)).toHaveLength(5);

    let afterSave = 0;
    const result = await services.closeAttention({ attentionId, userId: USER }, () => {
      afterSave += 1;
    });
    expect(result).toEqual({ ok: true });
    expect(afterSave).toBe(1);
    expect(notifier.cancelled).toEqual([attentionId]);
    expect(notifier.scheduled.has(attentionId)).toBe(false);
  });

  it('does not cancel anything if the attention could not be closed (a confirmed HPP stays open)', async () => {
    const { services, notifier } = build();
    const attentionId = await openWithMeasurement(services, 550);
    await services.milestones.start(attentionId, START);

    let afterSave = 0;
    const result = await services.closeAttention({ attentionId, userId: USER }, () => {
      afterSave += 1;
    });
    expect(result.ok).toBe(false);
    expect(afterSave).toBe(0);
    expect(notifier.cancelled).toEqual([]);
    expect(notifier.scheduled.get(attentionId)).toHaveLength(5);
  });
});
