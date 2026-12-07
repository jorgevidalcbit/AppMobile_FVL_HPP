/**
 * Tests for the factors of the box «Probabilidad de muerte» of P-05 (HU-09, CA-09.1 to CA-09.7): the
 * seven factors in the order of the flowchart, the hemoglobin and shock index highlighted by the
 * engine at both sides of each limit, the five factors without field never highlighted (V-12), the
 * highlight that follows the last measurement and the box that stays empty until the HPP is
 * confirmed. The thresholds belong to the engine: the tests only check what it decides.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  DEATH_FACTOR_IDS,
  readDeathFactors,
  type DeathFactor,
  type DeathFactorId,
} from '../../../../src/features/atencion/application/death-factors';
import { PORT } from '../../../core/motor/support';
import { CALM, diagnosisOf, measurementsOf, stateOf } from '../../../support/diagnosis-fixtures';

// Confirmada por A (1200 mL); 100/60 y FC 110 dan un IC de 1,10. El borrador de pruebas trae una
// hemoglobina de 9,5, así que aquí se quita: el resaltado parte de cero.
const HPP = {
  bleedingMl: 1200,
  systolic: 100,
  diastolic: 60,
  heartRate: 110,
  hemoglobinState: null,
  hemoglobinTenthsGdl: null,
} as const;

const factorsOf = (...drafts: Parameters<typeof measurementsOf>[0]): readonly DeathFactor[] =>
  readDeathFactors({ motor: PORT, state: stateOf(measurementsOf(drafts)) });

const highlightedOf = (...drafts: Parameters<typeof measurementsOf>[0]): readonly DeathFactorId[] =>
  factorsOf(...drafts)
    .filter((factor) => factor.highlighted)
    .map((factor) => factor.id);

describe('readDeathFactors · the list (CA-09.1, CA-09.5)', () => {
  it('lists the seven factors in the order of the flowchart', () => {
    expect(factorsOf(HPP).map((factor) => factor.id)).toEqual([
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

  it('says that only the hemoglobin and the shock index have a field', () => {
    const withField = factorsOf(HPP)
      .filter((factor) => factor.hasField)
      .map((factor) => factor.id);
    expect(withField).toEqual(['hemoglobin', 'shock-index']);
  });

  it('highlights nothing when no data reaches a limit', () => {
    expect(highlightedOf(HPP)).toEqual([]);
  });

  it('never highlights the five factors without field, whatever the measurement says (V-12)', () => {
    const extreme = {
      ...HPP,
      bleedingMl: 4000,
      heartRate: 160,
      systolic: 70,
      diastolic: 40,
      hemoglobinState: 'UNDER_10',
      hemoglobinTenthsGdl: 60,
      collapseOrCoagulopathy: true,
    } as const;
    const noField = factorsOf(extreme)
      .filter((factor) => !factor.hasField)
      .map((factor) => factor.highlighted);
    expect(noField).toEqual([false, false, false, false, false]);
  });
});

describe('readDeathFactors · hemoglobin (CA-09.2, CA-09.3)', () => {
  it('highlights it with the box «menor de 10» and no exact value', () => {
    expect(
      highlightedOf({ ...HPP, hemoglobinState: 'UNDER_10', hemoglobinTenthsGdl: null }),
    ).toEqual(['hemoglobin']);
  });

  it('highlights it with an exact value of 9.5', () => {
    expect(highlightedOf({ ...HPP, hemoglobinState: 'UNDER_10', hemoglobinTenthsGdl: 95 })).toEqual(
      ['hemoglobin'],
    );
  });

  it.each([
    [100, true],
    [101, false],
    [102, false],
  ] as const)('with an exact value of %i tenths it is highlighted: %s', (tenths, highlighted) => {
    expect(
      highlightedOf({ ...HPP, hemoglobinState: null, hemoglobinTenthsGdl: tenths }).includes(
        'hemoglobin',
      ),
    ).toBe(highlighted);
  });

  it('does not highlight it without hemoglobin data or with «no disponible»', () => {
    expect(highlightedOf({ ...HPP, hemoglobinState: null, hemoglobinTenthsGdl: null })).toEqual([]);
    expect(
      highlightedOf({ ...HPP, hemoglobinState: 'NOT_AVAILABLE', hemoglobinTenthsGdl: null }),
    ).toEqual([]);
  });
});

describe('readDeathFactors · shock index (CA-09.4)', () => {
  it.each([
    [139, false],
    [140, false],
    [141, true],
    [150, true],
  ] as const)('with systolic 100 and a heart rate of %i it is highlighted: %s', (rate, on) => {
    expect(highlightedOf({ ...HPP, heartRate: rate }).includes('shock-index')).toBe(on);
  });
});

describe('readDeathFactors · the last measurement (CA-09.6)', () => {
  it('follows the last measurement, not the worst one', () => {
    expect(
      highlightedOf(
        { ...HPP, heartRate: 150, hemoglobinState: 'UNDER_10', hemoglobinTenthsGdl: 90 },
        { ...HPP, heartRate: 80, hemoglobinState: null, hemoglobinTenthsGdl: 120 },
      ),
    ).toEqual([]);
  });

  it('updates when a reevaluation brings a value over the limit', () => {
    expect(highlightedOf(HPP, { ...HPP, heartRate: 145, hemoglobinState: 'UNDER_10' })).toEqual([
      'hemoglobin',
      'shock-index',
    ]);
  });
});

describe('readDeathFactors · without the HPP confirmed (CA-09.1)', () => {
  it('highlights nothing before the confirmation, even with the data over the limits', () => {
    expect(
      highlightedOf({
        ...CALM,
        heartRate: 150,
        hemoglobinState: 'UNDER_10',
        hemoglobinTenthsGdl: 90,
      }),
    ).toEqual([]);
  });
});

describe('readDiagnosis · the box of death factors (CA-09.1, CA-09.7)', () => {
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
});
