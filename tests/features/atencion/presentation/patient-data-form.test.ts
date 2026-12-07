/**
 * Tests for the state of the P-02 form without a screen: what the fields accept, which errors and
 * confirmations a press of «Continuar» gives, and when a confirmed warning is asked again (VAL-04).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  confirmPending,
  decideSubmit,
  dismissPending,
  editField,
  FIELD_MAX_LENGTHS,
  initialForm,
  liveAge,
  type FormState,
} from '../../../../src/features/atencion/presentation/patient-data-form';
import type { LocalDate } from '../../../../src/features/atencion/domain';

const TODAY: LocalDate = { year: 2026, month: 12, day: 3 };
const CONTEXT = { today: TODAY, visitDate: TODAY };

const empty = initialForm({ birthDate: null, weightTenthsKg: null });

const typed = (day: string, month: string, year: string, weight = ''): FormState =>
  editField(
    editField(editField(editField(empty, 'day', day), 'month', month), 'year', year),
    'weight',
    weight,
  );

describe('initialForm', () => {
  it('starts empty, with no error, no warning and nothing confirmed', () => {
    expect(empty).toEqual({
      fields: { day: '', month: '', year: '', weight: '' },
      errors: {},
      errorCount: 0,
      focusField: null,
      pending: [],
      confirmed: {},
    });
  });

  it('shows the saved data in the fields, the weight with a comma', () => {
    const form = initialForm({ birthDate: '1994-03-07', weightTenthsKg: 655 });
    expect(form.fields).toEqual({ day: '07', month: '03', year: '1994', weight: '65,5' });
  });

  it('does not ask again to confirm a saved value that has not changed', () => {
    const form = initialForm({ birthDate: '2020-01-01', weightTenthsKg: 200 });
    expect(decideSubmit(form, CONTEXT).kind).toBe('save');
  });
});

describe('editField', () => {
  it('keeps only digits in the date fields and cuts them to their length', () => {
    expect(editField(empty, 'day', '1a2').fields.day).toBe('12');
    expect(editField(empty, 'day', '123').fields.day).toBe('12');
    expect(editField(empty, 'month', '0-7').fields.month).toBe('07');
    expect(editField(empty, 'year', '19x9x4y5').fields.year).toBe('1994');
    expect(FIELD_MAX_LENGTHS).toEqual({ day: 2, month: 2, year: 4, weight: 5 });
  });

  it('keeps digits and the decimal separators in the weight, up to five characters', () => {
    expect(editField(empty, 'weight', '65,5').fields.weight).toBe('65,5');
    expect(editField(empty, 'weight', '65.5kg').fields.weight).toBe('65.5');
    expect(editField(empty, 'weight', 'abc').fields.weight).toBe('');
    expect(editField(empty, 'weight', '123456789').fields.weight).toBe('12345');
  });

  it('returns the same state when nothing changed', () => {
    expect(editField(empty, 'day', '')).toBe(empty);
  });

  it('clears the error of the field that changed and keeps the error of the other', () => {
    const failed = decideSubmit(typed('', '', ''), CONTEXT).state;
    expect(failed.errors).toEqual({ birthDate: 'BIRTH_DATE_REQUIRED' });
    const both = decideSubmit(editField(typed('', '', ''), 'weight', '0'), CONTEXT).state;
    expect(both.errors).toEqual({ birthDate: 'BIRTH_DATE_REQUIRED', weight: 'WEIGHT_INVALID' });
    expect(editField(both, 'day', '7').errors).toEqual({ weight: 'WEIGHT_INVALID' });
    expect(editField(both, 'weight', '65').errors).toEqual({ birthDate: 'BIRTH_DATE_REQUIRED' });
  });
});

describe('decideSubmit · errors', () => {
  it('gives MSG-02 with the focus on the date when it is missing', () => {
    const decision = decideSubmit(empty, CONTEXT);
    expect(decision.kind).toBe('errors');
    expect(decision.state).toMatchObject({
      errors: { birthDate: 'BIRTH_DATE_REQUIRED' },
      errorCount: 1,
      focusField: 'birthDate',
      pending: [],
    });
  });

  it('gives MSG-03 for a future date and the proposed message for a date that does not exist', () => {
    expect(decideSubmit(typed('4', '12', '2026'), CONTEXT).state.errors).toEqual({
      birthDate: 'BIRTH_DATE_FUTURE',
    });
    expect(decideSubmit(typed('30', '2', '1994'), CONTEXT).state.errors).toEqual({
      birthDate: 'BIRTH_DATE_INVALID',
    });
    expect(decideSubmit(typed('7', '3', '94'), CONTEXT).state.errors).toEqual({
      birthDate: 'BIRTH_DATE_INVALID',
    });
  });

  it('puts the focus on the weight when only the weight is wrong', () => {
    const decision = decideSubmit(typed('7', '3', '1994', '65,55'), CONTEXT);
    expect(decision.state).toMatchObject({
      errors: { weight: 'WEIGHT_INVALID' },
      focusField: 'weight',
    });
  });

  it('counts every failed press so the focus moves again', () => {
    const first = decideSubmit(empty, CONTEXT).state;
    expect(decideSubmit(first, CONTEXT).state.errorCount).toBe(2);
  });
});

describe('decideSubmit · confirmation of ranges (CA-02.3, CA-02.5)', () => {
  it('saves a valid date and no weight without asking anything', () => {
    const decision = decideSubmit(typed('7', '3', '1994'), CONTEXT);
    expect(decision).toMatchObject({
      kind: 'save',
      data: { birthDate: '1994-03-07', weightTenthsKg: null },
    });
  });

  it('asks to confirm an age out of range and does not save yet', () => {
    const decision = decideSubmit(typed('7', '3', '2020'), CONTEXT);
    expect(decision.kind).toBe('confirm');
    expect(decision.state.pending.map((warning) => [warning.field, warning.value])).toEqual([
      ['BIRTH_DATE', '6'],
    ]);
  });

  it('saves after «Confirmar»', () => {
    const asked = decideSubmit(typed('7', '3', '2020'), CONTEXT).state;
    const decision = decideSubmit(confirmPending(asked), CONTEXT);
    expect(decision).toMatchObject({ kind: 'save', data: { birthDate: '2020-03-07' } });
  });

  it('asks again when the confirmed value changes, and not when it comes back to the confirmed text', () => {
    const confirmed = confirmPending(decideSubmit(typed('7', '3', '2020'), CONTEXT).state);
    const changed = editField(confirmed, 'year', '2019');
    expect(decideSubmit(changed, CONTEXT).kind).toBe('confirm');
    const back = editField(changed, 'year', '2020');
    expect(decideSubmit(back, CONTEXT).kind).toBe('save');
  });

  it('confirms the age and the weight one at a time: a new weight out of range is asked again', () => {
    const both = decideSubmit(typed('7', '3', '2020', '20'), CONTEXT).state;
    expect(both.pending.map((warning) => warning.field)).toEqual(['BIRTH_DATE', 'WEIGHT_KG']);
    const confirmed = confirmPending(both);
    expect(decideSubmit(confirmed, CONTEXT).kind).toBe('save');
    const heavier = editField(confirmed, 'weight', '210');
    const decision = decideSubmit(heavier, CONTEXT);
    expect(decision.kind).toBe('confirm');
    expect(decision.state.pending.map((warning) => warning.field)).toEqual(['WEIGHT_KG']);
  });

  it('closes the warning with «Corregir» and puts the focus on the value', () => {
    const asked = decideSubmit(typed('7', '3', '2020', '20'), CONTEXT).state;
    const corrected = dismissPending(asked);
    expect(corrected).toMatchObject({ pending: [], focusField: 'birthDate' });
    expect(corrected.errorCount).toBe(asked.errorCount + 1);
    const weightOnly = decideSubmit(typed('7', '3', '1994', '20'), CONTEXT).state;
    expect(dismissPending(weightOnly).focusField).toBe('weight');
  });

  it('closes a warning as soon as a field is edited', () => {
    const asked = decideSubmit(typed('7', '3', '2020'), CONTEXT).state;
    expect(editField(asked, 'day', '8').pending).toEqual([]);
  });

  it('never saves with an error, even if a value was confirmed before', () => {
    const confirmed = confirmPending(decideSubmit(typed('7', '3', '2020'), CONTEXT).state);
    expect(decideSubmit(editField(confirmed, 'weight', '0'), CONTEXT).kind).toBe('errors');
  });
});

describe('liveAge', () => {
  const CONTEXT_LIVE = { today: TODAY, visitDate: { year: 2026, month: 12, day: 2 } };

  it('is the age on the day of the visit once the date is complete', () => {
    expect(liveAge(typed('7', '3', '1994'), CONTEXT_LIVE)).toBe(32);
    expect(liveAge(typed('2', '12', '1994'), CONTEXT_LIVE)).toBe(32);
    expect(liveAge(typed('3', '12', '1994'), CONTEXT_LIVE)).toBe(31);
  });

  it('is empty while the date is incomplete, impossible or in the future', () => {
    expect(liveAge(empty, CONTEXT_LIVE)).toBeNull();
    expect(liveAge(typed('7', '3', '19'), CONTEXT_LIVE)).toBeNull();
    expect(liveAge(typed('30', '2', '1994'), CONTEXT_LIVE)).toBeNull();
    expect(liveAge(typed('4', '12', '2026'), CONTEXT_LIVE)).toBeNull();
  });

  it('is empty for a date between the visit and today, which would give a negative age', () => {
    expect(liveAge(typed('3', '12', '2026'), CONTEXT_LIVE)).toBeNull();
  });
});
