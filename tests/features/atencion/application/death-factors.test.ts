/**
 * Tests for the seven factors of the notice «Probabilidad de muerte» (HUHPP_007): the order of
 * the approved document, and that each factor is only an identifier, with no mark, value or
 * percentage (V-53).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  DEATH_FACTOR_IDS,
  readDeathFactors,
} from '../../../../src/features/atencion/application/death-factors';

describe('readDeathFactors (HUHPP_007)', () => {
  it('gives the seven factors in the order of the approved document', () => {
    expect(readDeathFactors().map((factor) => factor.id)).toEqual([
      'third-stage',
      'hemoglobin',
      'shock-index',
      'base-deficit',
      'management-delay',
      'major-surgery',
      'fibrinogen',
    ]);
  });

  it('gives each factor only as information: no mark, value or percentage (V-53)', () => {
    readDeathFactors().forEach((factor) => expect(Object.keys(factor)).toEqual(['id']));
  });

  it('has no repeated factor and gives a new list each time', () => {
    expect(new Set(DEATH_FACTOR_IDS).size).toBe(DEATH_FACTOR_IDS.length);
    expect(readDeathFactors()).not.toBe(readDeathFactors());
    expect(readDeathFactors()).toEqual(readDeathFactors());
  });
});
