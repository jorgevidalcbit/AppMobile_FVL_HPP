/**
 * Tests for what P-13 says for each measurement (E-09, CA-E09.1, CA-E09.5): the cells of the table in
 * the order of the columns, the time as the clinician reads it in the local time of the phone, the IC
 * with a comma and two decimals, «Sin estadio» and «Sin dato» where there is none, and the sentence a
 * screen reader says for the whole row. The columns and their headers are the same list.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { HistoryRow } from '../../../../src/features/atencion';
import {
  cellOf,
  cellsOf,
  rowLabelOf,
} from '../../../../src/features/evaluacion/presentation/history/history-lines';
import {
  COLUMN_SPOKEN,
  COLUMN_TITLES,
  HISTORY_COLUMNS,
  HISTORY_TEXTS,
  RESULT_LABELS,
  STAGE_LABELS,
} from '../../../../src/features/evaluacion/presentation/history/history-texts';

// 03:30 UTC del 4 de diciembre de 2026 son las 22:30 del 3 de diciembre en Colombia (-300 min).
const AT = Date.UTC(2026, 11, 4, 3, 30);

const row = (overrides: Partial<HistoryRow> = {}): HistoryRow => ({
  eventId: 'm-1',
  number: 3,
  at: AT,
  offsetMin: -300,
  bleedingMl: 1200,
  systolic: 90,
  diastolic: 60,
  heartRate: 120,
  shockIndex: 1.33,
  result: 'MET',
  stage: 2,
  ...overrides,
});

describe('cellsOf', () => {
  it('gives one cell per column, in the order of the columns', () => {
    expect(cellsOf(row())).toEqual([
      '03/12/2026 22:30',
      '1200 mL',
      '90',
      '60',
      '120',
      '1,33',
      'Cumple',
      'Estadio II',
    ]);
    expect(cellsOf(row())).toHaveLength(HISTORY_COLUMNS.length);
  });

  it('is the same list that cellOf gives column by column', () => {
    expect(cellsOf(row())).toEqual(HISTORY_COLUMNS.map((column) => cellOf(row(), column)));
  });
});

describe('cellOf', () => {
  it('shows the time in the local time of the phone, with the date', () => {
    expect(cellOf(row(), 'dateTime')).toBe('03/12/2026 22:30');
    expect(cellOf(row({ offsetMin: 0 }), 'dateTime')).toBe('04/12/2026 03:30');
  });

  it('shows the volume in mL and the vital signs as typed', () => {
    const value = row({ bleedingMl: 500, systolic: 101, diastolic: 59, heartRate: 88 });
    expect(cellOf(value, 'volume')).toBe('500 mL');
    expect(cellOf(value, 'systolic')).toBe('101');
    expect(cellOf(value, 'diastolic')).toBe('59');
    expect(cellOf(value, 'heartRate')).toBe('88');
  });

  it.each([
    [1.1, '1,10'],
    [0.99, '0,99'],
    [2, '2,00'],
  ] as const)('shows the IC %f as %s', (shockIndex, text) => {
    expect(cellOf(row({ shockIndex }), 'shockIndex')).toBe(text);
  });

  it('says «Sin dato» when the engine gave no IC', () => {
    expect(cellOf(row({ shockIndex: null }), 'shockIndex')).toBe(HISTORY_TEXTS.noShockIndex);
  });

  it('says «Cumple» or «No cumple» for the result of that measurement', () => {
    expect(cellOf(row({ result: 'MET' }), 'result')).toBe(RESULT_LABELS.MET);
    expect(cellOf(row({ result: 'NOT_MET' }), 'result')).toBe('No cumple');
  });

  it.each([
    [1, 'Estadio I'],
    [2, 'Estadio II'],
    [3, 'Estadio III'],
  ] as const)('says the stage %i in Roman numerals', (stage, text) => {
    expect(cellOf(row({ stage }), 'stage')).toBe(text);
    expect(STAGE_LABELS[stage]).toBe(text);
  });

  it('says «Sin estadio» when the measurement assigns none', () => {
    expect(cellOf(row({ stage: null }), 'stage')).toBe(HISTORY_TEXTS.noStage);
  });

  it('does not repeat the result as a color: the words are in the cell', () => {
    expect(cellOf(row({ result: 'NOT_MET', stage: null }), 'result')).not.toBe('');
  });
});

describe('rowLabelOf (CA-E09.5)', () => {
  it('says the measurement and every value after its header, in one sentence', () => {
    expect(rowLabelOf(row())).toBe(
      [
        'Medición 3',
        'Fecha y hora: 03/12/2026 22:30',
        'Volumen: 1200 mL',
        'Tensión sistólica: 90',
        'Tensión diastólica: 60',
        'Frecuencia cardíaca: 120',
        'Índice de choque: 1,33',
        'Resultado: Cumple',
        'Estadio: Estadio II',
      ].join('. '),
    );
  });

  it('keeps «Sin dato» and «Sin estadio» in the spoken row', () => {
    const label = rowLabelOf(row({ shockIndex: null, stage: null, result: 'NOT_MET' }));
    expect(label).toContain('Índice de choque: Sin dato');
    expect(label).toContain('Estadio: Sin estadio');
    expect(label).toContain('Resultado: No cumple');
  });
});

describe('columns', () => {
  it('has a short header and a spoken name for every column', () => {
    expect(Object.keys(COLUMN_TITLES).sort()).toEqual([...HISTORY_COLUMNS].sort());
    expect(Object.keys(COLUMN_SPOKEN).sort()).toEqual([...HISTORY_COLUMNS].sort());
  });

  it('has the headers of the table of E-09: time, volume, TAS, TAD, FC, IC, result and stage', () => {
    expect(HISTORY_COLUMNS.map((column) => COLUMN_TITLES[column])).toEqual([
      'Fecha y hora',
      'Volumen',
      'TAS',
      'TAD',
      'FC',
      'IC',
      'Resultado',
      'Estadio',
    ]);
  });
});

describe('texts', () => {
  it('names no patient', () => {
    expect(JSON.stringify(HISTORY_TEXTS)).not.toMatch(/paciente|nombre|documento/i);
  });
});
