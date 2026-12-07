/**
 * Tests for what the summary of an attention says about the last confirmed evaluation (HU-03): the
 * last one by time (the order they were saved in does not matter), the count, the shock index from
 * the rules or «sin calcular», and the text of each line; and, since HU-04, the line of the diagnosis
 * result and the one of a closed attention.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import fc from 'fast-check';

import type { MeasurementFact } from '../../../../src/features/atencion/application/header-facts';
import { ATTENTION_TEXTS } from '../../../../src/features/atencion/presentation/attention-texts';
import {
  closedLineOf,
  diagnosisLineOf,
  evaluationLinesOf,
} from '../../../../src/features/atencion/presentation/evaluation-summary-lines';
import { evaluationSummaryOf } from '../../../../src/features/atencion/presentation/use-attention-summary';
import { completeDraft, measurementFor } from '../../../support/measurement-fixtures';

const fact = (seq: number, ic: number | null, bleedingMl = 100 * seq): MeasurementFact => ({
  event: measurementFor({ seq, draft: completeDraft({ bleedingMl }) }),
  ic,
});

describe('evaluationSummaryOf', () => {
  it('is null while there is no confirmed evaluation', () => {
    expect(evaluationSummaryOf([])).toBeNull();
  });

  it('shows the values of the only evaluation, with its shock index', () => {
    const summary = evaluationSummaryOf([fact(1, 1.1, 600)]);
    expect(summary).toMatchObject({
      count: 1,
      bleedingMl: 600,
      systolic: 100,
      diastolic: 60,
      heartRate: 110,
      shockIndex: '1,10',
      offsetMin: -300,
    });
  });

  it('shows the last one by time, whatever the order they come in', () => {
    const first = fact(1, 0.8);
    const second = fact(2, 1.33);
    const third = fact(3, 1.5);
    const ordered = evaluationSummaryOf([first, second, third]);
    const shuffled = evaluationSummaryOf([third, first, second]);
    const reversed = evaluationSummaryOf([second, third, first]);
    expect(ordered?.shockIndex).toBe('1,50');
    expect(shuffled).toEqual(ordered);
    expect(reversed).toEqual(ordered);
    expect(ordered?.count).toBe(3);
  });

  it('says there is no shock index when the rules could not calculate it', () => {
    expect(evaluationSummaryOf([fact(1, null)])?.shockIndex).toBeNull();
  });

  it('does not show an index outside the valid range', () => {
    expect(evaluationSummaryOf([fact(1, Number.NaN)])?.shockIndex).toBeNull();
    expect(evaluationSummaryOf([fact(1, 99)])?.shockIndex).toBeNull();
  });

  it('is the same for any order of the same evaluations (property)', () => {
    const seqs = fc
      .array(fc.integer({ min: 1, max: 40 }), { minLength: 1, maxLength: 8 })
      .map((list) => [...new Set(list)]);
    fc.assert(
      fc.property(seqs, fc.nat(), (list, shift) => {
        const facts = list.map((seq) => fact(seq, 1 + (seq % 5) / 10));
        const at = shift % facts.length;
        const rotated = [...facts.slice(at), ...facts.slice(0, at)];
        const expected = evaluationSummaryOf(facts);
        expect(evaluationSummaryOf([...facts].reverse())).toEqual(expected);
        expect(evaluationSummaryOf(rotated)).toEqual(expected);
        expect(expected?.count).toBe(facts.length);
      }),
    );
  });
});

describe('evaluationLinesOf', () => {
  const summary = evaluationSummaryOf([fact(1, 1.1, 600)]);

  it('has one line per datum, in order', () => {
    expect(summary).not.toBeNull();
    const lines = evaluationLinesOf(summary!);
    expect(lines.map((line) => line.id)).toEqual([
      'bleeding',
      'pressure',
      'heart-rate',
      'ic',
      'at',
    ]);
    expect(lines.map((line) => line.text).slice(0, 4)).toEqual([
      'Sangrado: 600 mL',
      'Presión arterial: 100/60 mmHg',
      'Frecuencia cardíaca: 110 lpm',
      'Índice de choque: 1,10',
    ]);
  });

  it('writes the time of the evaluation in the local time of the phone', () => {
    // 1_060_000 ms desde 1970 con -300 min: 31/12/1969 19:17 hora local.
    const at = evaluationLinesOf(summary!).find((line) => line.id === 'at');
    expect(at?.text).toBe(`${ATTENTION_TEXTS.evaluationAt}: 31/12/1969 19:17`);
  });

  it('says «Sin calcular» when there is no shock index', () => {
    const none = evaluationSummaryOf([fact(1, null)]);
    const ic = evaluationLinesOf(none!).find((line) => line.id === 'ic');
    expect(ic?.text).toBe(
      `${ATTENTION_TEXTS.evaluationShockIndex}: ${ATTENTION_TEXTS.evaluationShockIndexMissing}`,
    );
  });
});

describe('texts of the evaluation in the summary', () => {
  it('counts in singular and plural', () => {
    expect(ATTENTION_TEXTS.evaluationCount(1)).toBe('1 evaluación registrada');
    expect(ATTENTION_TEXTS.evaluationCount(2)).toBe('2 evaluaciones registradas');
  });
});

describe('diagnosisLineOf (HU-04)', () => {
  it('says the HPP is confirmed with the criterion of the first confirmation', () => {
    expect(diagnosisLineOf({ result: 'CONFIRMED', criterion: 'A' })).toBe(
      'Hemorragia confirmada (criterio A)',
    );
    expect(diagnosisLineOf({ result: 'CONFIRMED', criterion: 'B' })).toBe(
      'Hemorragia confirmada (criterio B)',
    );
  });

  it('says only that it is confirmed when the criterion is not known', () => {
    expect(diagnosisLineOf({ result: 'CONFIRMED', criterion: null })).toBe('Hemorragia confirmada');
  });

  it('says it does not meet the definition', () => {
    expect(diagnosisLineOf({ result: 'NOT_MET', criterion: null })).toBe(
      ATTENTION_TEXTS.diagnosisNotMet,
    );
  });
});

describe('closedLineOf (HU-04)', () => {
  it('says the attention was closed because it does not meet the definition', () => {
    expect(closedLineOf({ result: 'NOT_MET', criterion: null })).toBe(
      'Atención cerrada: No cumple con la definición',
    );
  });

  it('says only that it is closed when the result cannot be read (for example without rules)', () => {
    expect(closedLineOf(null)).toBe('Atención cerrada');
    expect(closedLineOf({ result: 'CONFIRMED', criterion: 'A' })).toBe('Atención cerrada');
  });
});
