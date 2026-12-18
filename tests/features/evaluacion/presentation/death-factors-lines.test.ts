/**
 * Tests for the texts and lines of the notice «Probabilidad de muerte» (HUHPP_007): the title,
 * the opening sentence and the seven factors literal from the approved document, and one line per
 * factor with its label only (V-53).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  DEATH_FACTOR_IDS,
  readDeathFactors,
} from '../../../../src/features/atencion/application/death-factors';
import { deathFactorLinesOf } from '../../../../src/features/evaluacion/presentation/diagnosis/death-factors-lines';
import {
  DEATH_FACTOR_LABELS,
  DEATH_FACTORS_TEXTS,
} from '../../../../src/features/evaluacion/presentation/diagnosis/death-factors-texts';

// Texto literal de HUHPP_007 v1.1, escenario 1.
const APPROVED_FACTORS = [
  'No realizar manejo activo del tercer periodo del parto.',
  'Hemoglobina menor a 10.',
  'Índice de choque mayor a 1,4.',
  'Déficit de base mayor a -10.',
  'Inicio del manejo con más de 20 minutos de sangrado.',
  'Procedimiento quirúrgico mayor.',
  'Fibrinógeno menor a 200.',
];

describe('DEATH_FACTORS_TEXTS (HUHPP_007, escenario 1)', () => {
  it('has the title and the opening sentence of the approved document', () => {
    expect(DEATH_FACTORS_TEXTS.title).toBe('Probabilidad de muerte');
    expect(DEATH_FACTORS_TEXTS.reminder).toBe('Recuerde revisar la Probabilidad de muerte');
  });

  it('has the seven factors literal from the approved document, in its order', () => {
    expect(DEATH_FACTOR_IDS.map((id) => DEATH_FACTOR_LABELS[id])).toEqual(APPROVED_FACTORS);
  });

  it('gives no percentage or number of probability of death', () => {
    const all = [DEATH_FACTORS_TEXTS.title, DEATH_FACTORS_TEXTS.reminder, ...APPROVED_FACTORS];
    all.forEach((text) => expect(text).not.toMatch(/%/));
  });
});

describe('deathFactorLinesOf', () => {
  it('gives one line per factor, with its label and nothing else', () => {
    const lines = deathFactorLinesOf(readDeathFactors());
    expect(lines).toHaveLength(7);
    expect(lines.map((line) => line.label)).toEqual(APPROVED_FACTORS);
    lines.forEach((line) => expect(Object.keys(line).sort()).toEqual(['id', 'label']));
  });

  it('gives no line without factors', () => {
    expect(deathFactorLinesOf([])).toEqual([]);
  });
});
