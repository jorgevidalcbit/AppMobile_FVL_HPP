/**
 * Tests for what the notice «Probabilidad de muerte» says for each factor (HU-09, HUHPP_007): the
 * seven labels of the flowchart in order, as plain information with no mark (V-53).
 *
 * @author Jorge Vidal Orozco
 * @version 2.0.0
 */

import { deathFactorLinesOf } from '../../../../src/features/evaluacion/presentation/diagnosis/death-factors-lines';
import {
  DEATH_FACTOR_LABELS,
  DEATH_FACTORS_TEXTS,
} from '../../../../src/features/evaluacion/presentation/diagnosis/death-factors-texts';
import { deathFactorsOf } from '../../../support/diagnosis-views';

describe('deathFactorLinesOf', () => {
  it('reads the seven labels of the flowchart in order, with the wording of HUHPP_007', () => {
    expect(deathFactorLinesOf(deathFactorsOf()).map((line) => line.label)).toEqual([
      'No realizar manejo activo del tercer periodo del parto',
      'Hemoglobina menor a 10',
      'IC mayor a 1,4',
      'Déficit de base mayor a -10',
      'Inicio del manejo con más de 20 minutos de sangrado',
      'Procedimiento quirúrgico mayor',
      'Fibrinógeno menor a 200',
    ]);
  });

  it('has a label for every factor and a line is only its identifier and label', () => {
    const lines = deathFactorLinesOf(deathFactorsOf());
    lines.forEach((line) => {
      expect(Object.keys(line)).toEqual(['id', 'label']);
      expect(line.label).toBe(DEATH_FACTOR_LABELS[line.id]);
    });
  });

  it('has the title and the opening sentence of the notice', () => {
    expect(DEATH_FACTORS_TEXTS.title).toBe('Probabilidad de muerte');
    expect(DEATH_FACTORS_TEXTS.reminder).toBe('Recuerde revisar la Probabilidad de muerte');
  });
});
