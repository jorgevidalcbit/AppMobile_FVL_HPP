/**
 * Tests for what P-05 says and offers for a diagnosis (HU-04): the title, the criterion with its
 * signs, the confirmation time in the local time of the measurement and the actions of each result,
 * open or closed (CA-04.1 to CA-04.12, D4-09).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  actionsOf,
  confirmedAtTextOf,
  criterionTextOf,
  titleOf,
} from '../../../../src/features/evaluacion/presentation/diagnosis/diagnosis-lines';
import {
  CONFIRMED_AT,
  confirmedByB,
  confirmedDiagnosis,
  notMetDiagnosis,
} from '../../../support/diagnosis-views';

describe('titleOf', () => {
  it('names each result', () => {
    expect(titleOf(confirmedDiagnosis())).toBe('Hemorragia confirmada');
    expect(titleOf(notMetDiagnosis())).toBe('No cumple con la definición');
  });
});

describe('criterionTextOf', () => {
  it('says criterion A with its threshold', () => {
    expect(criterionTextOf(confirmedDiagnosis())).toBe(
      'Criterio A: volumen de 500 mL o más con tiempo de sangrado menor de 2 horas.',
    );
  });

  it('says criterion B with the abnormal signs, in the order they come', () => {
    expect(criterionTextOf(confirmedByB(['TAS <100', 'FC >100', 'IC ≥1']))).toBe(
      'Criterio B: volumen de 300 mL o más con al menos un signo anormal: TAS <100, FC >100, IC ≥1.',
    );
  });

  it('says criterion B with one sign', () => {
    expect(criterionTextOf(confirmedByB(['Tono uterino anormal']))).toBe(
      'Criterio B: volumen de 300 mL o más con al menos un signo anormal: Tono uterino anormal.',
    );
  });

  it('says nothing with «No cumple»', () => {
    expect(criterionTextOf(notMetDiagnosis())).toBeNull();
  });
});

describe('confirmedAtTextOf', () => {
  it('shows the hour and minute of the local time of the measurement', () => {
    expect(confirmedAtTextOf(confirmedDiagnosis())).toBe('Hora de confirmación: 22:30');
  });

  it('uses the offset the measurement was saved with, not the one of the reader', () => {
    const utc = confirmedDiagnosis({ confirmedAt: CONFIRMED_AT, confirmedOffsetMin: 0 });
    expect(confirmedAtTextOf(utc)).toBe('Hora de confirmación: 03:30');
  });

  it('says nothing without a confirmation', () => {
    expect(confirmedAtTextOf(notMetDiagnosis())).toBeNull();
  });
});

describe('actionsOf', () => {
  const none = { evaluate: false, viewSeverity: false, reevaluate: false, close: false };

  it('offers «Ver severidad» only, with the HPP confirmed (A or B)', () => {
    expect(actionsOf({ diagnosis: confirmedDiagnosis(), open: true })).toEqual({
      ...none,
      viewSeverity: true,
    });
    expect(actionsOf({ diagnosis: confirmedByB(), open: true })).toEqual({
      ...none,
      viewSeverity: true,
    });
  });

  it('offers «Reevaluar» and «Cerrar atención», with «No cumple»', () => {
    expect(actionsOf({ diagnosis: notMetDiagnosis(), open: true })).toEqual({
      ...none,
      reevaluate: true,
      close: true,
    });
  });

  it('offers the clinical evaluation, with no result', () => {
    expect(actionsOf({ diagnosis: null, open: true })).toEqual({ ...none, evaluate: true });
  });

  it('offers nothing that changes a closed attention, whatever the result', () => {
    expect(actionsOf({ diagnosis: notMetDiagnosis(), open: false })).toEqual(none);
    expect(actionsOf({ diagnosis: confirmedDiagnosis(), open: false })).toEqual(none);
    expect(actionsOf({ diagnosis: null, open: false })).toEqual(none);
  });
});
