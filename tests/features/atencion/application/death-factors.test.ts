/**
 * Tests for the factors of the notice «Probabilidad de muerte» (HU-09, HUHPP_007, CA-09.1, CA-09.5,
 * CA-09.7): the seven factors in the order of the flowchart, only as information (nothing is marked
 * or inferred, V-53), the same list for the same measurements and the box that stays empty until the
 * HPP is confirmed.
 *
 * @author Jorge Vidal Orozco
 * @version 2.0.0
 */

import {
  DEATH_FACTOR_IDS,
  readDeathFactors,
} from '../../../../src/features/atencion/application/death-factors';
import { diagnosisOf } from '../../../support/diagnosis-fixtures';

// Confirmada por A (1200 mL con menos de 2 horas de sangrado).
const HPP = {
  bleedingMl: 1200,
  systolic: 100,
  diastolic: 60,
  heartRate: 110,
} as const;

describe('readDeathFactors · the list (CA-09.1)', () => {
  it('gives the seven factors in the order of the flowchart', () => {
    expect(readDeathFactors().map((factor) => factor.id)).toEqual([
      'third-stage',
      'hemoglobin',
      'shock-index',
      'base-deficit',
      'management-delay',
      'major-surgery',
      'fibrinogen',
    ]);
    expect(DEATH_FACTOR_IDS).toHaveLength(7);
  });

  it('carries nothing but the identifier: no mark, no value, no percentage (V-53)', () => {
    readDeathFactors().forEach((factor) => expect(Object.keys(factor)).toEqual(['id']));
  });
});

describe('readDiagnosis · the notice of death factors (CA-09.1, CA-09.7)', () => {
  it('gives the seven factors once the HPP is confirmed', () => {
    expect(diagnosisOf([HPP])?.deathFactors).toHaveLength(7);
  });

  it('gives no factors while the result is «No cumple»', () => {
    expect(diagnosisOf([{ bleedingMl: 100 }])).toMatchObject({
      result: 'NOT_MET',
      deathFactors: [],
    });
  });

  it('is the same list for the same measurements (no network is used)', () => {
    expect(diagnosisOf([HPP])?.deathFactors).toEqual(diagnosisOf([HPP])?.deathFactors);
  });

  it('is the same list whatever the data: the factors do not depend on the measurement', () => {
    expect(diagnosisOf([HPP])?.deathFactors).toEqual(
      diagnosisOf([{ ...HPP, heartRate: 150, hemoglobinState: 'UNDER_10' }])?.deathFactors,
    );
  });
});
