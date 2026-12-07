/**
 * Tests for the actions of the care lane by complexity level (CA-01.3, CA-01.4).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import {
  actionsForLevel,
  COMPLEXITY_LEVELS,
  LANE_ACTIONS,
  type ComplexityLevel,
} from '../../../../src/features/atencion/domain';

describe('actionsForLevel', () => {
  it('low complexity shows only the aids of severity (CA-01.3)', () => {
    expect(actionsForLevel('LOW')).toEqual(['severity-aids']);
  });

  it('low complexity hides the tamponade test, the surgical control, the massive transfusion package and the arterial gases', () => {
    const shown = actionsForLevel('LOW');
    for (const hidden of [
      'tamponade-test',
      'surgical-control',
      'massive-transfusion-package',
      'arterial-gases',
    ] as const) {
      expect(shown).not.toContain(hidden);
    }
  });

  it('medium or high complexity also shows the arterial gases as an aid of severity (CA-01.4)', () => {
    const shown = actionsForLevel('MEDIUM_HIGH');
    expect(shown).toContain('severity-aids');
    expect(shown).toContain('arterial-gases');
  });

  it('medium or high complexity shows every action of the lane, in the order of the menus', () => {
    expect(actionsForLevel('MEDIUM_HIGH')).toEqual([...LANE_ACTIONS]);
  });

  it('has no repeated action', () => {
    for (const level of COMPLEXITY_LEVELS) {
      expect(new Set(actionsForLevel(level)).size).toBe(actionsForLevel(level).length);
    }
  });

  it('low is always a part of medium or high, in the same order (property)', async () => {
    await fc.assert(
      fc.property(fc.constantFrom<ComplexityLevel>(...COMPLEXITY_LEVELS), (level) => {
        const low = actionsForLevel('LOW');
        const shown = actionsForLevel(level);
        const kept = shown.filter((action) => low.includes(action));
        expect(kept).toEqual(low);
        expect(shown.length).toBeGreaterThanOrEqual(low.length);
      }),
    );
  });
});
