/**
 * Tests for the consultation aids that each level offers on P-06 (HU-08, CA-08.1, CA-08.2, RN-08.3):
 * the wheel of the shock index and the shock table in every attention, and the base deficit
 * classification («Gases arteriales») only in medium or high complexity.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  aidsForLevel,
  isShockAid,
  SHOCK_AIDS,
} from '../../../../src/features/atencion/domain/shock-aids';

describe('aidsForLevel', () => {
  it('offers the wheel and the shock table, and not the base deficit, in low complexity', () => {
    expect(aidsForLevel('LOW')).toEqual(['shock-index-wheel', 'shock-table']);
  });

  it('offers the three aids in medium or high complexity, in order', () => {
    expect(aidsForLevel('MEDIUM_HIGH')).toEqual([
      'shock-index-wheel',
      'shock-table',
      'base-deficit',
    ]);
    expect(aidsForLevel('MEDIUM_HIGH')).toEqual([...SHOCK_AIDS]);
  });
});

describe('isShockAid', () => {
  it('accepts the three aids and nothing else', () => {
    SHOCK_AIDS.forEach((aid) => expect(isShockAid(aid)).toBe(true));
    expect(isShockAid('wheel')).toBe(false);
    expect(isShockAid('')).toBe(false);
    expect(isShockAid(null)).toBe(false);
    expect(isShockAid(undefined)).toBe(false);
  });
});
