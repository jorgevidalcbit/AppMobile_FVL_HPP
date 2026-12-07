/**
 * Tests for the pure state of the form of P-03 (HU-03): what the keyboard lets in, how the texts are
 * read into a draft, which texts block the review, the exclusive hemoglobin boxes and the order of
 * the focus. A property test checks that a complete draft written as text and read again is the
 * same draft.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import { formatTenths } from '../../../../src/features/atencion';
import {
  draftOfForm,
  EMPTY_FORM,
  firstOnScreen,
  hemoglobinViewOfForm,
  selectChoice,
  SCREEN_ORDER,
  setText,
  TEXT_MAX_LENGTH,
  toggleHemoglobin,
  type EvaluationForm,
} from '../../../../src/features/evaluacion/presentation/evaluation-form';
import { completeDraftArbitrary } from '../../../support/measurement-arbitraries';

const withTexts = (texts: Partial<EvaluationForm['texts']>): EvaluationForm => ({
  ...EMPTY_FORM,
  texts: { ...EMPTY_FORM.texts, ...texts },
});

describe('setText', () => {
  it('lets only digits into the whole-number fields', () => {
    expect(setText(EMPTY_FORM, 'bleedingMl', '6a0-0 ,.').texts.bleedingMl).toBe('600');
    expect(setText(EMPTY_FORM, 'systolic', '1,20').texts.systolic).toBe('120');
  });

  it('lets digits and the decimal separator into the one-decimal fields', () => {
    expect(setText(EMPTY_FORM, 'temperature', '36,5 °C').texts.temperature).toBe('36,5');
    expect(setText(EMPTY_FORM, 'hemoglobin', '9.5g').texts.hemoglobin).toBe('9.5');
  });

  it('cuts the text at the maximum length of the field', () => {
    const long = '1'.repeat(TEXT_MAX_LENGTH + 4);
    expect(setText(EMPTY_FORM, 'heartRate', long).texts.heartRate).toHaveLength(TEXT_MAX_LENGTH);
  });

  it('changes only the field it is given', () => {
    const next = setText(EMPTY_FORM, 'diastolic', '70');
    expect(next.texts).toEqual({ ...EMPTY_FORM.texts, diastolic: '70' });
    expect(EMPTY_FORM.texts.diastolic).toBe('');
  });
});

describe('selectChoice', () => {
  it('chooses an option and clears it when it is tapped again', () => {
    const chosen = selectChoice(EMPTY_FORM, 'skinColor', 'CYANOTIC');
    expect(chosen.skinColor).toBe('CYANOTIC');
    expect(selectChoice(chosen, 'skinColor', 'CYANOTIC').skinColor).toBeNull();
  });

  it('changes the option when another one is tapped', () => {
    const chosen = selectChoice(EMPTY_FORM, 'consciousness', 'AGITATED');
    expect(selectChoice(chosen, 'consciousness', 'CONFUSED').consciousness).toBe('CONFUSED');
  });

  it('keeps the bleeding time when it is tapped again (it is required)', () => {
    const chosen = selectChoice(EMPTY_FORM, 'bleedingTime', 'LESS_THAN_2H');
    expect(selectChoice(chosen, 'bleedingTime', 'LESS_THAN_2H').bleedingTime).toBe('LESS_THAN_2H');
  });

  it('clears a yes/no answer by tapping it again and switches it by tapping the other', () => {
    const yes = selectChoice(EMPTY_FORM, 'abnormalUterineTone', true);
    expect(selectChoice(yes, 'abnormalUterineTone', false).abnormalUterineTone).toBe(false);
    expect(selectChoice(yes, 'abnormalUterineTone', true).abnormalUterineTone).toBeNull();
    const no = selectChoice(EMPTY_FORM, 'collapseOrCoagulopathy', false);
    expect(no.collapseOrCoagulopathy).toBe(false);
  });
});

describe('draftOfForm', () => {
  it('reads the numbers of each field, with a decimal in temperature and hemoglobin', () => {
    const form = withTexts({
      bleedingMl: '600',
      systolic: '100',
      diastolic: '60',
      heartRate: '110',
      temperature: '36,5',
      hemoglobin: '9.5',
    });
    const { draft, unreadable } = draftOfForm(form);
    expect(draft).toMatchObject({
      bleedingMl: 600,
      systolic: 100,
      diastolic: 60,
      heartRate: 110,
      temperatureTenthsC: 365,
      hemoglobinTenthsGdl: 95,
    });
    expect(unreadable).toEqual([]);
  });

  it('leaves an empty text as no value and does not call it unreadable', () => {
    const { draft, unreadable } = draftOfForm(EMPTY_FORM);
    expect(draft.bleedingMl).toBeNull();
    expect(draft.temperatureTenthsC).toBeNull();
    expect(unreadable).toEqual([]);
  });

  it('reports a text that is not a number and never turns it into a value', () => {
    const form = withTexts({ temperature: '36,55', hemoglobin: '1,2,3', heartRate: '90' });
    const { draft, unreadable } = draftOfForm(form);
    expect(unreadable).toEqual(['temperature', 'hemoglobin']);
    expect(draft.temperatureTenthsC).toBeNull();
    expect(draft.hemoglobinTenthsGdl).toBeNull();
    expect(draft.heartRate).toBe(90);
  });

  it('copies the options and the manual hemoglobin box', () => {
    const form: EvaluationForm = {
      ...EMPTY_FORM,
      method: 'COMPRESS_WEIGHT',
      bleedingTime: 'TWO_HOURS_OR_MORE',
      abnormalUterineTone: true,
      consciousness: 'LETHARGIC',
      skinColor: 'PALE_SWEATY',
      capillaryRefill: 'OVER_3S',
      hemoglobinState: 'NOT_AVAILABLE',
      collapseOrCoagulopathy: false,
    };
    expect(draftOfForm(form).draft).toMatchObject({
      method: 'COMPRESS_WEIGHT',
      bleedingTime: 'TWO_HOURS_OR_MORE',
      abnormalUterineTone: true,
      consciousness: 'LETHARGIC',
      skinColor: 'PALE_SWEATY',
      capillaryRefill: 'OVER_3S',
      hemoglobinState: 'NOT_AVAILABLE',
      collapseOrCoagulopathy: false,
    });
  });

  it('has no field for the respiratory rate (CA-03.8)', () => {
    expect(Object.keys(draftOfForm(EMPTY_FORM).draft).join(' ')).not.toMatch(/resp/i);
    expect(Object.keys(EMPTY_FORM).join(' ')).not.toMatch(/resp/i);
  });

  it('reads back the same draft from a complete draft written as text (property)', () => {
    fc.assert(
      fc.property(completeDraftArbitrary, (draft) => {
        const form: EvaluationForm = {
          texts: {
            bleedingMl: draft.bleedingMl.toString(),
            systolic: draft.systolic.toString(),
            diastolic: draft.diastolic.toString(),
            heartRate: draft.heartRate.toString(),
            temperature:
              draft.temperatureTenthsC === null ? '' : formatTenths(draft.temperatureTenthsC),
            hemoglobin:
              draft.hemoglobinTenthsGdl === null
                ? ''
                : formatTenths(draft.hemoglobinTenthsGdl, '.'),
          },
          method: draft.method,
          bleedingTime: draft.bleedingTime,
          abnormalUterineTone: draft.abnormalUterineTone,
          consciousness: draft.consciousness,
          skinColor: draft.skinColor,
          capillaryRefill: draft.capillaryRefill,
          hemoglobinState: draft.hemoglobinState,
          collapseOrCoagulopathy: draft.collapseOrCoagulopathy,
        };
        const read = draftOfForm(form);
        expect(read.unreadable).toEqual([]);
        expect(read.draft).toEqual(draft);
      }),
    );
  });
});

describe('hemoglobin boxes', () => {
  it('start unchecked and enabled', () => {
    expect(hemoglobinViewOfForm(EMPTY_FORM)).toEqual({
      under10Checked: false,
      notAvailableChecked: false,
      under10Enabled: true,
      notAvailableEnabled: true,
    });
  });

  it('are exclusive: marking one unmarks the other and marking it again clears it', () => {
    const under = toggleHemoglobin(EMPTY_FORM, 'UNDER_10');
    expect(under.hemoglobinState).toBe('UNDER_10');
    const switched = toggleHemoglobin(under, 'NOT_AVAILABLE');
    expect(switched.hemoglobinState).toBe('NOT_AVAILABLE');
    expect(toggleHemoglobin(switched, 'NOT_AVAILABLE').hemoglobinState).toBeNull();
  });

  it('adjust themselves to an exact value under 10 and cannot be changed by hand', () => {
    const typed = withTexts({ hemoglobin: '9,5' });
    const view = hemoglobinViewOfForm(typed);
    expect(view.under10Checked).toBe(true);
    expect(view.notAvailableChecked).toBe(false);
    expect(view.under10Enabled).toBe(false);
    expect(view.notAvailableEnabled).toBe(false);
    expect(toggleHemoglobin(typed, 'NOT_AVAILABLE')).toEqual(typed);
  });

  it('never show «no disponible» next to an exact value', () => {
    const typed: EvaluationForm = {
      ...withTexts({ hemoglobin: '12' }),
      hemoglobinState: 'NOT_AVAILABLE',
    };
    const view = hemoglobinViewOfForm(typed);
    expect(view.notAvailableChecked).toBe(false);
    expect(view.under10Checked).toBe(false);
  });

  it('go back to the manual choice when the exact value is erased', () => {
    const manual = toggleHemoglobin(EMPTY_FORM, 'NOT_AVAILABLE');
    const typed = setText(manual, 'hemoglobin', '8');
    expect(hemoglobinViewOfForm(typed).under10Checked).toBe(true);
    const erased = setText(typed, 'hemoglobin', '');
    expect(hemoglobinViewOfForm(erased).notAvailableChecked).toBe(true);
    expect(hemoglobinViewOfForm(erased).under10Enabled).toBe(true);
  });
});

describe('firstOnScreen', () => {
  it('gives the first of the fields in the order of the screen', () => {
    expect(firstOnScreen(['heartRate', 'systolic', 'bleedingTime'])).toBe('bleedingTime');
    expect(firstOnScreen(['hemoglobinTenthsGdl', 'collapseOrCoagulopathy'])).toBe(
      'hemoglobinTenthsGdl',
    );
  });

  it('gives null when there is nothing to focus', () => {
    expect(firstOnScreen([])).toBeNull();
  });

  it('lists each evaluation field once', () => {
    expect(new Set(SCREEN_ORDER).size).toBe(SCREEN_ORDER.length);
    expect(SCREEN_ORDER).toHaveLength(Object.keys(draftOfForm(EMPTY_FORM).draft).length);
  });
});
