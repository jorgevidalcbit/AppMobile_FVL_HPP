/**
 * Tests of the history and the current value of the «Tono uterino anormal» (HUHPP_003, scenario 2.1;
 * HUHPP_006, scenario 2): each registered value keeps its own date and time, none is overwritten,
 * the last one registered is the current one and an evaluation that leaves the tone unanswered
 * registers nothing.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import {
  currentUterineToneOf,
  uterineToneHistoryOf,
} from '../../../../src/features/atencion/domain';
import { completeDraft, measurementFor } from '../../../support/measurement-fixtures';

const withTone = (seq: number, tone: boolean | null, occurredAt?: number) =>
  measurementFor({ seq, occurredAt, draft: completeDraft({ abnormalUterineTone: tone }) });

describe('uterineToneHistoryOf', () => {
  it('is empty before any evaluation', () => {
    expect(uterineToneHistoryOf([])).toEqual([]);
    expect(currentUterineToneOf([])).toBeNull();
  });

  it('keeps every value registered with the date and time of its own evaluation', () => {
    const history = uterineToneHistoryOf([
      withTone(1, false, 1_000),
      withTone(2, true, 2_000),
      withTone(3, false, 3_000),
    ]);
    expect(history.map((record) => [record.abnormal, record.recordedAt])).toEqual([
      [false, 1_000],
      [true, 2_000],
      [false, 3_000],
    ]);
    expect(history.every((record) => record.offsetMin === -300)).toBe(true);
  });

  it('does not depend on the order in which the evaluations are given', () => {
    const first = withTone(1, false, 1_000);
    const second = withTone(2, true, 2_000);
    expect(uterineToneHistoryOf([second, first])).toEqual(uterineToneHistoryOf([first, second]));
  });

  it('adds nothing for an evaluation that leaves the tone unanswered', () => {
    const history = uterineToneHistoryOf([withTone(1, true, 1_000), withTone(2, null, 2_000)]);
    expect(history).toHaveLength(1);
    expect(history[0]?.abnormal).toBe(true);
  });
});

describe('currentUterineToneOf', () => {
  it('is the last value registered', () => {
    const current = currentUterineToneOf([withTone(1, false, 1_000), withTone(2, true, 2_000)]);
    expect(current).toMatchObject({ abnormal: true, recordedAt: 2_000 });
  });

  it('keeps the last value registered when a later evaluation leaves the tone unanswered', () => {
    const current = currentUterineToneOf([
      withTone(1, true, 1_000),
      withTone(2, null, 2_000),
      withTone(3, null, 3_000),
    ]);
    expect(current).toMatchObject({ abnormal: true, recordedAt: 1_000 });
  });

  it('is replaced by a later evaluation that registers the opposite value', () => {
    const current = currentUterineToneOf([withTone(1, true, 1_000), withTone(2, false, 2_000)]);
    expect(current).toMatchObject({ abnormal: false, recordedAt: 2_000 });
  });

  it('is empty while no evaluation registered the tone', () => {
    expect(currentUterineToneOf([withTone(1, null), withTone(2, null)])).toBeNull();
  });
});

describe('uterine tone (properties)', () => {
  const tones = fc.array(fc.constantFrom<boolean | null>(true, false, null), {
    minLength: 0,
    maxLength: 15,
  });

  it('the current value is the last non-empty one and the history has one record per value', async () => {
    await fc.assert(
      fc.property(tones, (values) => {
        const measurements = values.map((tone, index) =>
          withTone(index + 1, tone, 1_000 * (index + 1)),
        );
        const registered = values.filter((tone): tone is boolean => tone !== null);
        const history = uterineToneHistoryOf(measurements);
        expect(history.map((record) => record.abnormal)).toEqual(registered);
        expect(currentUterineToneOf(measurements)?.abnormal ?? null).toBe(
          registered.at(-1) ?? null,
        );
      }),
    );
  });
});
