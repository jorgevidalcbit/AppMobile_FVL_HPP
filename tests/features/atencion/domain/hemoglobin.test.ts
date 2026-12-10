/**
 * Tests for the hemoglobin field of P-03 (D3-14, CA-03.7): the two boxes and the exact value
 * adjust each other, and erasing the value gives the manual choice back.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  EMPTY_HEMOGLOBIN_INPUT,
  HEMOGLOBIN_UNDER_10_TENTHS,
  hemoglobinStateOf,
  hemoglobinViewOf,
  toggleHemoglobinState,
  withHemoglobinValue,
  type HemoglobinInput,
} from '../../../../src/features/atencion/domain';

describe('hemoglobinViewOf', () => {
  it('starts with both boxes empty and enabled', () => {
    expect(hemoglobinViewOf(EMPTY_HEMOGLOBIN_INPUT)).toEqual({
      under10Checked: false,
      notAvailableChecked: false,
      under10Enabled: true,
      notAvailableEnabled: true,
    });
  });

  it('checks «menor de 10» by itself with an exact 9.5 and disables the other box (CA-03.7)', () => {
    const view = hemoglobinViewOf(withHemoglobinValue(EMPTY_HEMOGLOBIN_INPUT, 95));
    expect(view.under10Checked).toBe(true);
    expect(view.notAvailableChecked).toBe(false);
    expect(view.notAvailableEnabled).toBe(false);
  });

  it('checks «menor o igual de 10» with an exact 10.0, the boundary (HUHPP_003)', () => {
    const view = hemoglobinViewOf(withHemoglobinValue(EMPTY_HEMOGLOBIN_INPUT, 100));
    expect(view.under10Checked).toBe(true);
    expect(view.notAvailableEnabled).toBe(false);
  });

  it('treats 9.9 as below 10 and 10.1 as not', () => {
    expect(hemoglobinStateOf(withHemoglobinValue(EMPTY_HEMOGLOBIN_INPUT, 99))).toBe('UNDER_10');
    expect(hemoglobinStateOf(withHemoglobinValue(EMPTY_HEMOGLOBIN_INPUT, 101))).toBeNull();
    expect(HEMOGLOBIN_UNDER_10_TENTHS).toBe(100);
  });
});

describe('toggleHemoglobinState', () => {
  it('checks one box and unchecks the other', () => {
    const under = toggleHemoglobinState(EMPTY_HEMOGLOBIN_INPUT, 'UNDER_10');
    expect(hemoglobinStateOf(under)).toBe('UNDER_10');
    const notAvailable = toggleHemoglobinState(under, 'NOT_AVAILABLE');
    expect(hemoglobinStateOf(notAvailable)).toBe('NOT_AVAILABLE');
    expect(hemoglobinViewOf(notAvailable).under10Checked).toBe(false);
  });

  it('removes the choice when the checked box is pressed again', () => {
    const under = toggleHemoglobinState(EMPTY_HEMOGLOBIN_INPUT, 'UNDER_10');
    expect(hemoglobinStateOf(toggleHemoglobinState(under, 'UNDER_10'))).toBeNull();
  });

  it('does nothing while there is an exact value', () => {
    const withValue = withHemoglobinValue(EMPTY_HEMOGLOBIN_INPUT, 120);
    expect(toggleHemoglobinState(withValue, 'UNDER_10')).toBe(withValue);
    expect(toggleHemoglobinState(withValue, 'NOT_AVAILABLE')).toBe(withValue);
  });
});

describe('manual choice and exact value', () => {
  const manual = toggleHemoglobinState(EMPTY_HEMOGLOBIN_INPUT, 'NOT_AVAILABLE');

  it('drops «no disponible» while an exact value is typed', () => {
    const typed = withHemoglobinValue(manual, 120);
    expect(hemoglobinStateOf(typed)).toBeNull();
    expect(hemoglobinViewOf(typed).notAvailableChecked).toBe(false);
  });

  it('gives «no disponible» back when the value is erased', () => {
    const erased = withHemoglobinValue(withHemoglobinValue(manual, 120), null);
    expect(hemoglobinStateOf(erased)).toBe('NOT_AVAILABLE');
    expect(hemoglobinViewOf(erased).notAvailableEnabled).toBe(true);
  });

  it('keeps a manual «menor de 10» that the value contradicts out of the saved state', () => {
    const under = toggleHemoglobinState(EMPTY_HEMOGLOBIN_INPUT, 'UNDER_10');
    expect(hemoglobinStateOf(withHemoglobinValue(under, 120))).toBeNull();
    expect(hemoglobinStateOf(withHemoglobinValue(withHemoglobinValue(under, 120), null))).toBe(
      'UNDER_10',
    );
  });
});

describe('input is never mutated', () => {
  it('returns new objects', () => {
    const before: HemoglobinInput = { manualState: 'UNDER_10', tenthsGdl: null };
    const frozen = Object.freeze({ ...before });
    expect(() => withHemoglobinValue(frozen, 50)).not.toThrow();
    expect(() => toggleHemoglobinState(frozen, 'NOT_AVAILABLE')).not.toThrow();
    expect(frozen).toEqual(before);
  });
});
