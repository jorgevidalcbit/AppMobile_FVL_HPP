/**
 * Tests for the content of the consultation aids (HU-08): the shock table has the four rows of
 * RN-08.1, the base deficit classification the four classes of RN-08.2, the wheel the stages of the
 * flowchart (P06-S07), every row is read as one sentence and there is a title and a subtitle for each
 * aid. The content is only text: nothing in it is a number the app computes with (V-06).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  AIDS_TEXTS,
  BASE_DEFICIT_ROWS,
  ROWS_OF_AID,
  rowLabelOf,
  SHOCK_TABLE_ROWS,
  WHEEL_ROWS,
} from '../../../../src/features/evaluacion/presentation/aids/aids-content';
import { SHOCK_AIDS } from '../../../../src/features/atencion/domain/shock-aids';

const valueOf = (row: (typeof SHOCK_TABLE_ROWS)[number], label: string): string | undefined =>
  row.fields.find((item) => item.label === label)?.value;

describe('shock table (RN-08.1)', () => {
  it('has four rows, from 10 to 15 % to more than 35 %', () => {
    expect(SHOCK_TABLE_ROWS.map((row) => row.title)).toEqual([
      'Pérdida de 10 a 15 % (500 a 1.000 mL)',
      'Pérdida de 16 a 25 % (1.000 a 1.500 mL)',
      'Pérdida de 26 a 35 % (1.500 a 2.000 mL)',
      'Pérdida de más de 35 % (más de 2.000 mL)',
    ]);
  });

  it('gives each row its pulse, systolic pressure, grade and transfusion', () => {
    expect(SHOCK_TABLE_ROWS.map((row) => valueOf(row, 'Pulso'))).toEqual([
      '60 a 90',
      '91 a 100',
      '101 a 120',
      'Mayor de 120',
    ]);
    expect(SHOCK_TABLE_ROWS.map((row) => valueOf(row, 'Presión sistólica'))).toEqual([
      'Mayor de 90',
      '80 a 90',
      '70 a 79',
      'Menor de 70',
    ]);
    expect(SHOCK_TABLE_ROWS.map((row) => valueOf(row, 'Grado de choque'))).toEqual([
      'Choque compensado',
      'Leve',
      'Moderado',
      'Severo',
    ]);
    expect(SHOCK_TABLE_ROWS.map((row) => valueOf(row, 'Transfusión'))).toEqual([
      'Usualmente no requerida',
      'Posible',
      'Usualmente requerida',
      'Transfusión masiva probable',
    ]);
  });

  it('gives each row the same six fields', () => {
    SHOCK_TABLE_ROWS.forEach((row) => expect(row.fields).toHaveLength(6));
  });
});

describe('base deficit classification (RN-08.2)', () => {
  it('has the four classes with their limits, shock and transfusion', () => {
    expect(BASE_DEFICIT_ROWS.map((row) => [row.title, valueOf(row, 'Déficit de base')])).toEqual([
      ['Clase I', 'Menor o igual a 2'],
      ['Clase II', 'Mayor de 2 hasta 6'],
      ['Clase III', 'Mayor de 6 hasta 10'],
      ['Clase IV', 'Mayor de 10'],
    ]);
    expect(BASE_DEFICIT_ROWS.map((row) => valueOf(row, 'Choque'))).toEqual([
      'Sin choque',
      'Leve',
      'Moderado',
      'Severo',
    ]);
    expect(BASE_DEFICIT_ROWS.map((row) => valueOf(row, 'Transfusión'))).toEqual([
      'No',
      'Considerar',
      'Sí',
      'Transfusión masiva',
    ]);
  });
});

describe('wheel of the shock index (P06-S07)', () => {
  it('has the stages of the flowchart, with its own values (V-03)', () => {
    expect(WHEEL_ROWS.map((row) => [row.title, row.fields[0]?.value])).toEqual([
      ['Estadio I', 'Menor a 0,9'],
      ['Estadio II', '1 a 1,4'],
      ['Estadio III', 'Mayor a 1,4'],
      ['Estadio IV', 'Colapso'],
    ]);
  });
});

describe('rowLabelOf', () => {
  it('reads the title and every field as one sentence', () => {
    expect(rowLabelOf(BASE_DEFICIT_ROWS[0]!)).toBe(
      'Clase I. Déficit de base: Menor o igual a 2. Choque: Sin choque. Transfusión: No.',
    );
  });
});

describe('the aids', () => {
  it('have rows, a title and a subtitle each', () => {
    SHOCK_AIDS.forEach((aid) => {
      expect(ROWS_OF_AID[aid].length).toBeGreaterThan(0);
      expect(AIDS_TEXTS.titles[aid].length).toBeGreaterThan(0);
      expect(AIDS_TEXTS.subtitles[aid].length).toBeGreaterThan(0);
    });
  });

  it('name the base deficit aid «Gases arteriales» with its classification', () => {
    expect(AIDS_TEXTS.titles['base-deficit']).toBe('Gases arteriales');
    expect(AIDS_TEXTS.subtitles['base-deficit']).toBe(
      'Clasificación del choque hipovolémico por déficit de base',
    );
  });
});
