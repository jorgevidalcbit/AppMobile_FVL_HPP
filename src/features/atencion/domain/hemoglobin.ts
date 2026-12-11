/**
 * Hemoglobin field of P-03 (D3-14, CA-03.7). Two exclusive boxes («Hemoglobina menor o igual de
 * 10 g/dL» and «Dato no disponible») and an optional exact value that adjust each other:
 *
 * - With an exact value, «menor o igual de 10» is checked by itself when the value is 10.0 or below
 *   (HUHPP_003) and unchecked otherwise; neither box can be changed by hand and «no disponible»
 *   shows unchecked.
 * - Without it, the boxes are the manual choice of the person (one at most).
 * - Erasing the exact value gives the manual choice back, as it was before typing.
 *
 * Pure code. Values in tenths of g/dL, so 9.5 is 95 and no decimal arithmetic is needed.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { HemoglobinState } from './measurement-fields';

export const HEMOGLOBIN_UNDER_10_TENTHS = 100;

export type HemoglobinInput = {
  // Lo que la persona marcó a mano; se conserva mientras haya un valor exacto.
  readonly manualState: HemoglobinState | null;
  readonly tenthsGdl: number | null;
};

export const EMPTY_HEMOGLOBIN_INPUT: HemoglobinInput = { manualState: null, tenthsGdl: null };

export type HemoglobinView = {
  readonly under10Checked: boolean;
  readonly notAvailableChecked: boolean;
  readonly under10Enabled: boolean;
  readonly notAvailableEnabled: boolean;
};

// Estado que se guarda: el que sale del valor exacto si lo hay (nunca «no disponible» con valor) o el manual.
export const hemoglobinStateOf = (input: HemoglobinInput): HemoglobinState | null => {
  if (input.tenthsGdl !== null) {
    return input.tenthsGdl <= HEMOGLOBIN_UNDER_10_TENTHS ? 'UNDER_10' : null;
  }
  return input.manualState;
};

export const hemoglobinViewOf = (input: HemoglobinInput): HemoglobinView => {
  const state = hemoglobinStateOf(input);
  const hasValue = input.tenthsGdl !== null;
  return {
    under10Checked: state === 'UNDER_10',
    notAvailableChecked: state === 'NOT_AVAILABLE',
    under10Enabled: !hasValue,
    notAvailableEnabled: !hasValue,
  };
};

export const withHemoglobinValue = (
  input: HemoglobinInput,
  tenthsGdl: number | null,
): HemoglobinInput => ({ manualState: input.manualState, tenthsGdl });

// Marcar una casilla desmarca la otra; marcarla de nuevo la quita. Sin efecto con un valor exacto.
export const toggleHemoglobinState = (
  input: HemoglobinInput,
  state: HemoglobinState,
): HemoglobinInput =>
  input.tenthsGdl !== null
    ? input
    : { manualState: input.manualState === state ? null : state, tenthsGdl: null };
