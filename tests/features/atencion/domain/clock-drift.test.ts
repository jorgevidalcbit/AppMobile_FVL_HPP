/**
 * Tests for the detection of a manual change of the device clock (HU-12, CA-12.11): the wall clock
 * against the monotonic one while the app runs, and the last instant seen after a restart. Small
 * differences (the automatic adjustment of the clock) are not a change.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import {
  backwardShiftSince,
  CLOCK_TOLERANCE_MS,
  clockShiftBetween,
} from '../../../../src/features/atencion/domain';

const sample = (wall: number, monotonic: number) => ({ wall, monotonic });

describe('clockShiftBetween · while the app runs', () => {
  it('sees nothing when both clocks advance together', () => {
    expect(clockShiftBetween(sample(1_000, 50), sample(2_000, 1_050))).toBeNull();
  });

  it('ignores a small automatic adjustment', () => {
    expect(clockShiftBetween(sample(0, 0), sample(1_000 + CLOCK_TOLERANCE_MS, 1_000))).toBeNull();
  });

  it('reports a clock set forward with a positive shift', () => {
    expect(clockShiftBetween(sample(0, 0), sample(3_601_000, 1_000))).toBe(3_600_000);
  });

  it('reports a clock set back with a negative shift', () => {
    expect(clockShiftBetween(sample(10_000_000, 0), sample(9_000_000, 1_000))).toBe(-1_001_000);
  });

  it('never reports a shift inside the tolerance (property)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1_000_000 }),
        fc.integer({ min: 0, max: 1_000_000 }),
        fc.integer({ min: -CLOCK_TOLERANCE_MS, max: CLOCK_TOLERANCE_MS }),
        (wall, monotonic, jitter) => {
          const later = sample(wall + monotonic + jitter, monotonic);
          expect(clockShiftBetween(sample(wall, 0), later)).toBeNull();
        },
      ),
    );
  });
});

describe('backwardShiftSince · after a restart', () => {
  it('has nothing to compare the first time an attention is seen', () => {
    expect(backwardShiftSince(null, 5_000)).toBeNull();
  });

  it('sees nothing when the clock moved forward', () => {
    expect(backwardShiftSince(1_000, 9_000_000)).toBeNull();
  });

  it('ignores a small step back inside the tolerance', () => {
    expect(backwardShiftSince(10_000, 10_000 - CLOCK_TOLERANCE_MS)).toBeNull();
  });

  it('reports a clock that is before the last instant seen', () => {
    expect(backwardShiftSince(10_000_000, 4_000_000)).toBe(-6_000_000);
  });
});
