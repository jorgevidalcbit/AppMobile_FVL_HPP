/**
 * Tests for the rows of P-04 «Resumen antes de confirmar» (HU-03): every field of the draft shows in
 * its block with units and labels, an empty field says «Sin dato» and nothing is invented, and the
 * hemoglobin never shows «no disponible» next to an exact value.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import { EMPTY_DRAFT } from '../../../../src/features/atencion';
import { summaryBlocksOf } from '../../../../src/features/evaluacion/presentation/evaluation-summary-rows';
import {
  EVALUATION_TEXTS,
  FIELD_NAMES,
} from '../../../../src/features/evaluacion/presentation/evaluation-texts';
import { completeDraftArbitrary } from '../../../support/measurement-arbitraries';
import { completeDraft } from '../../../support/measurement-fixtures';

const valuesOf = (draft: Parameters<typeof summaryBlocksOf>[0]): Record<string, string> =>
  Object.fromEntries(
    summaryBlocksOf(draft).flatMap((block) => block.rows.map((row) => [row.field, row.value])),
  );

describe('summaryBlocksOf', () => {
  it('has the three blocks of P-03 in order', () => {
    expect(summaryBlocksOf(EMPTY_DRAFT).map((block) => block.id)).toEqual([
      'bleeding',
      'vitals',
      'findings',
    ]);
    expect(summaryBlocksOf(EMPTY_DRAFT).map((block) => block.title)).toEqual([
      EVALUATION_TEXTS.bleedingBlock,
      EVALUATION_TEXTS.vitalsBlock,
      EVALUATION_TEXTS.findingsBlock,
    ]);
  });

  it('shows every field of a complete draft with its unit or label', () => {
    expect(valuesOf(completeDraft())).toEqual({
      bleedingMl: '600 mL',
      method: 'Bolsa graduada',
      bleedingTime: 'Menos de 2 horas',
      systolic: '100 mmHg',
      diastolic: '60 mmHg',
      heartRate: '110 lpm',
      temperatureTenthsC: '36,5 °C',
      abnormalUterineTone: 'No',
      consciousness: 'Normal',
      skinColor: 'Normal',
      capillaryRefill: '3 segundos o menos',
      hemoglobinTenthsGdl: '9,5 g/dL (Menor o igual de 10 g/dL)',
      collapseOrCoagulopathy: 'No',
    });
  });

  it('says «Sin dato» for every field of an empty draft', () => {
    for (const value of Object.values(valuesOf(EMPTY_DRAFT))) {
      expect(value).toBe(EVALUATION_TEXTS.noAnswer);
    }
  });

  it('labels each row with the name of the field', () => {
    for (const block of summaryBlocksOf(completeDraft())) {
      for (const row of block.rows) {
        expect(row.label).toBe(FIELD_NAMES[row.field]);
      }
    }
  });

  it('shows «Sí» for a positive yes/no answer', () => {
    const values = valuesOf(
      completeDraft({ abnormalUterineTone: true, collapseOrCoagulopathy: true }),
    );
    expect(values.abnormalUterineTone).toBe('Sí');
    expect(values.collapseOrCoagulopathy).toBe('Sí');
  });

  describe('hemoglobin', () => {
    const hemoglobin = (state: 'UNDER_10' | 'NOT_AVAILABLE' | null, tenths: number | null) =>
      valuesOf({ ...EMPTY_DRAFT, hemoglobinState: state, hemoglobinTenthsGdl: tenths })
        .hemoglobinTenthsGdl;

    it('shows only the box that was marked when there is no exact value', () => {
      expect(hemoglobin('UNDER_10', null)).toBe('Menor o igual de 10 g/dL');
      expect(hemoglobin('NOT_AVAILABLE', null)).toBe('Dato no disponible en el momento');
    });

    it('shows the exact value and the state that follows from it', () => {
      expect(hemoglobin(null, 95)).toBe('9,5 g/dL (Menor o igual de 10 g/dL)');
      expect(hemoglobin(null, 100)).toBe('10,0 g/dL (Menor o igual de 10 g/dL)');
      expect(hemoglobin(null, 101)).toBe('10,1 g/dL');
      expect(hemoglobin(null, 123)).toBe('12,3 g/dL');
    });

    it('never shows «no disponible» next to an exact value', () => {
      expect(hemoglobin('NOT_AVAILABLE', 120)).toBe('12,0 g/dL');
    });
  });

  it('never writes an invented value for any draft (property)', () => {
    fc.assert(
      fc.property(completeDraftArbitrary, (draft) => {
        for (const value of Object.values(valuesOf(draft))) {
          expect(value).not.toMatch(/undefined|null|NaN|\[object/);
          expect(value.trim()).not.toBe('');
        }
        expect(valuesOf(draft).bleedingMl).toBe(`${draft.bleedingMl.toString()} mL`);
      }),
    );
  });
});
