/**
 * Tests for what the box «Probabilidad de muerte» says for each factor (HU-09, CA-09.5, CA-09.8): a
 * factor highlighted by the engine is «Presente» by text and is announced as «presente», the ones
 * without field say so and are never present, and the summary counts only the highlighted ones.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  deathFactorLinesOf,
  presentCountOf,
  statusOf,
  summaryOf,
} from '../../../../src/features/evaluacion/presentation/diagnosis/death-factors-lines';
import {
  DEATH_FACTOR_LABELS,
  DEATH_FACTORS_TEXTS,
} from '../../../../src/features/evaluacion/presentation/diagnosis/death-factors-texts';
import { deathFactorsOf } from '../../../support/diagnosis-views';

describe('statusOf', () => {
  it('is present for a highlighted factor with field', () => {
    expect(statusOf({ id: 'hemoglobin', hasField: true, highlighted: true })).toBe('present');
  });

  it('is none for a factor with field that is not highlighted', () => {
    expect(statusOf({ id: 'shock-index', hasField: true, highlighted: false })).toBe('none');
  });

  it('is no-field for a factor without field, even if it came highlighted', () => {
    expect(statusOf({ id: 'fibrinogen', hasField: false, highlighted: true })).toBe('no-field');
  });
});

describe('deathFactorLinesOf', () => {
  it('writes the seven labels of the flowchart', () => {
    expect(deathFactorLinesOf(deathFactorsOf()).map((line) => line.label)).toEqual([
      'No realizar manejo activo del tercer periodo del parto',
      'Hemoglobina menor o igual a 10',
      'IC mayor a 1,4',
      'Déficit de base mayor a -10',
      'Inicio del manejo con más de 20 minutos de sangrado',
      'Procedimiento quirúrgico mayor',
      'Fibrinógeno menor a 200',
    ]);
    expect(Object.keys(DEATH_FACTOR_LABELS)).toHaveLength(7);
  });

  it('marks a present factor with the text «Presente» and announces it as «presente»', () => {
    const [, hemoglobin] = deathFactorLinesOf(deathFactorsOf(['hemoglobin']));
    expect(hemoglobin).toMatchObject({
      status: 'present',
      badge: 'Presente',
      accessibilityLabel: 'Hemoglobina menor o igual a 10: presente',
    });
  });

  it('says «Sin dato en la app» for the five factors without field and never marks them', () => {
    const lines = deathFactorLinesOf(deathFactorsOf(['hemoglobin', 'shock-index']));
    const noField = lines.filter((line) => line.status === 'no-field');
    expect(noField.map((line) => line.id)).toEqual([
      'third-stage',
      'base-deficit',
      'management-delay',
      'major-surgery',
      'fibrinogen',
    ]);
    expect(noField.every((line) => line.badge === DEATH_FACTORS_TEXTS.noField)).toBe(true);
  });

  it('has no badge for a factor with field that is not present', () => {
    const [, hemoglobin] = deathFactorLinesOf(deathFactorsOf());
    expect(hemoglobin).toMatchObject({
      status: 'none',
      badge: null,
      accessibilityLabel: 'Hemoglobina menor o igual a 10: sin marcar',
    });
  });
});

describe('summaryOf', () => {
  it('says that no factor is marked', () => {
    expect(summaryOf(deathFactorLinesOf(deathFactorsOf()))).toBe(DEATH_FACTORS_TEXTS.none);
  });

  it('counts one and two factors', () => {
    expect(summaryOf(deathFactorLinesOf(deathFactorsOf(['shock-index'])))).toBe(
      '1 factor presente según la última medición.',
    );
    const two = deathFactorLinesOf(deathFactorsOf(['hemoglobin', 'shock-index']));
    expect(presentCountOf(two)).toBe(2);
    expect(summaryOf(two)).toBe('2 factores presentes según la última medición.');
  });
});
