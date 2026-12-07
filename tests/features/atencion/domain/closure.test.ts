/**
 * Tests for the closing of an attention with the result «No cumple» (HU-04, R-DX-06): the closed
 * attention and the one state change that records it (BR-04.x). The domain only builds the records;
 * the rules engine decides whether the attention may close.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  CLOSED_STEP,
  closureOf,
  isConsistentAttention,
  NOT_MET_CLOSE_REASON,
  type ClosureInput,
} from '../../../../src/features/atencion/domain';
import { recordsFor } from '../../../support/attention-fixtures';

const OPENED = Date.UTC(2026, 11, 4, 3, 15);
const CLOSE_AT = OPENED + 3_600_000;

const input = (overrides: Partial<ClosureInput> = {}): ClosureInput => {
  const records = recordsFor({ n: 1, openedAt: OPENED });
  return {
    attention: records.attention,
    stateChanges: [records.stateChange],
    stateId: 'c0000002-0000-4000-8000-000000000000',
    userId: 'user-1',
    now: CLOSE_AT,
    offsetMin: -300,
    ...overrides,
  };
};

describe('closureOf', () => {
  it('closes the attention at the given time, in the final step, with the next revision', () => {
    const base = input();
    const closure = closureOf(base)!;
    expect(closure.attention).toEqual({
      ...base.attention,
      visitState: 'CLOSED',
      closedAt: CLOSE_AT,
      closedOffsetMin: -300,
      currentStep: CLOSED_STEP,
      localRevision: base.attention.localRevision + 1,
    });
    expect(isConsistentAttention(closure.attention)).toBe(true);
  });

  it('records one state change CLOSED with the fixed reason that does not continue the attention', () => {
    const closure = closureOf(input())!;
    expect(closure.stateChange).toEqual({
      id: 'c0000002-0000-4000-8000-000000000000',
      attentionId: closure.attention.attentionId,
      ord: 2,
      state: 'CLOSED',
      occurredAt: CLOSE_AT,
      offsetMin: -300,
      userId: 'user-1',
      reason: NOT_MET_CLOSE_REASON,
      continuesAttention: false,
    });
  });

  it('gives the order that follows the last one, whatever the order they come in', () => {
    const records = recordsFor({ n: 1, openedAt: OPENED });
    const changes = [
      { ...records.stateChange, id: 'x2', ord: 3 },
      records.stateChange,
      { ...records.stateChange, id: 'x1', ord: 2 },
    ];
    expect(closureOf(input({ stateChanges: changes }))!.stateChange.ord).toBe(4);
  });

  it('starts at order 1 when the attention has no state change yet', () => {
    expect(closureOf(input({ stateChanges: [] }))!.stateChange.ord).toBe(1);
  });

  it('closes at the very moment of the opening', () => {
    expect(closureOf(input({ now: OPENED }))).not.toBeNull();
  });

  it('does not change what it receives', () => {
    const base = input();
    const frozen = Object.freeze({
      ...base,
      attention: Object.freeze({ ...base.attention }),
      stateChanges: Object.freeze([...base.stateChanges]),
    });
    expect(() => closureOf(frozen)).not.toThrow();
    expect(base.attention.visitState).toBe('OPEN');
  });

  it('is null for an attention that is already closed', () => {
    const closed = closureOf(input())!.attention;
    expect(closureOf(input({ attention: closed }))).toBeNull();
  });

  it.each([
    ['before the opening', OPENED - 1],
    ['not a number', Number.NaN],
    ['infinite', Number.POSITIVE_INFINITY],
  ])('is null when the time is %s', (_title, now) => {
    expect(closureOf(input({ now }))).toBeNull();
  });

  it.each([-300.5, Number.NaN])('is null when the offset is %s', (offsetMin) => {
    expect(closureOf(input({ offsetMin }))).toBeNull();
  });
});
