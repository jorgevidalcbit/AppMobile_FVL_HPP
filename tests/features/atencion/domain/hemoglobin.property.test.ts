/**
 * Property tests (PBT-01) for the hemoglobin field: P30 the saved state follows the exact value
 * (10.0 or below means «menor o igual de 10», never «no disponible» with a value; HUHPP_003) and, without a value, it is
 * the manual choice; P30b after any sequence of presses and typing the boxes are never both
 * checked and erasing the value gives back the manual choice.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import {
  EMPTY_HEMOGLOBIN_INPUT,
  hemoglobinStateOf,
  hemoglobinViewOf,
  toggleHemoglobinState,
  withHemoglobinValue,
  type HemoglobinInput,
} from '../../../../src/features/atencion/domain';

type Step =
  | { readonly kind: 'under10' }
  | { readonly kind: 'notAvailable' }
  | { readonly kind: 'value'; readonly tenths: number }
  | { readonly kind: 'erase' };

const step: fc.Arbitrary<Step> = fc.oneof(
  fc.constant<Step>({ kind: 'under10' }),
  fc.constant<Step>({ kind: 'notAvailable' }),
  fc.integer({ min: 0, max: 400 }).map<Step>((tenths) => ({ kind: 'value', tenths })),
  fc.constant<Step>({ kind: 'erase' }),
);

const apply = (input: HemoglobinInput, next: Step): HemoglobinInput => {
  switch (next.kind) {
    case 'under10':
      return toggleHemoglobinState(input, 'UNDER_10');
    case 'notAvailable':
      return toggleHemoglobinState(input, 'NOT_AVAILABLE');
    case 'value':
      return withHemoglobinValue(input, next.tenths);
    case 'erase':
      return withHemoglobinValue(input, null);
  }
};

describe('P30: the saved hemoglobin state follows the exact value', () => {
  it('is «menor o igual de 10» up to and including 10.0 and never «no disponible» with a value', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 400 }),
        fc.constantFrom('UNDER_10', 'NOT_AVAILABLE', null),
        (tenths, manualState) => {
          const state = hemoglobinStateOf({ manualState, tenthsGdl: tenths });
          expect(state).toBe(tenths <= 100 ? 'UNDER_10' : null);
        },
      ),
    );
  });

  it('is the manual choice when there is no value', () => {
    fc.assert(
      fc.property(fc.constantFrom('UNDER_10', 'NOT_AVAILABLE', null), (manualState) => {
        expect(hemoglobinStateOf({ manualState, tenthsGdl: null })).toBe(manualState);
      }),
    );
  });
});

describe('P30b: any sequence of presses and typing keeps the boxes consistent', () => {
  it('never checks both boxes, never saves «no disponible» with a value, and erasing restores the manual choice', () => {
    fc.assert(
      fc.property(fc.array(step, { maxLength: 30 }), (steps) => {
        let input = EMPTY_HEMOGLOBIN_INPUT;
        for (const next of steps) {
          input = apply(input, next);
          const view = hemoglobinViewOf(input);
          expect(view.under10Checked && view.notAvailableChecked).toBe(false);
          if (input.tenthsGdl !== null) {
            expect(hemoglobinStateOf(input)).not.toBe('NOT_AVAILABLE');
            expect(view.notAvailableEnabled).toBe(false);
            expect(view.under10Enabled).toBe(false);
          } else {
            expect(hemoglobinStateOf(input)).toBe(input.manualState);
          }
        }
        const erased = withHemoglobinValue(input, null);
        expect(hemoglobinStateOf(erased)).toBe(erased.manualState);
      }),
    );
  });
});
