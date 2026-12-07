/**
 * In-memory draft of the evaluation on screen (D3-09, D3-18): the form of P-03 and the range
 * warnings the person confirmed. It lets P-04 read what P-03 wrote and give it back untouched on
 * «Corregir datos». It belongs to ONE attention at a time and is cleared when the evaluation is
 * confirmed, cancelled or abandoned. Nothing clinical is kept after that: the confirmed measurement
 * lives only in SQLite.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { create } from 'zustand';

import type { EvaluationRangeWarning, RangeConfirmations } from '../../atencion';
import { withConfirmations } from './evaluation-issues';
import { EMPTY_FORM, type EvaluationForm } from './evaluation-form';

type DraftState = {
  readonly attentionId: string | null;
  readonly form: EvaluationForm;
  readonly confirmations: RangeConfirmations;
  // Empieza el borrador de una atención; si ya era de esa atención, lo conserva.
  readonly begin: (attentionId: string) => void;
  readonly update: (change: (form: EvaluationForm) => EvaluationForm) => void;
  readonly confirmRanges: (warnings: readonly EvaluationRangeWarning[]) => void;
  readonly clear: () => void;
};

export const useEvaluationDraftStore = create<DraftState>()((set) => ({
  attentionId: null,
  form: EMPTY_FORM,
  confirmations: {},
  begin: (attentionId) =>
    set((state) =>
      state.attentionId === attentionId
        ? state
        : { attentionId, form: EMPTY_FORM, confirmations: {} },
    ),
  update: (change) => set((state) => ({ form: change(state.form) })),
  confirmRanges: (warnings) =>
    set((state) => ({ confirmations: withConfirmations(state.confirmations, warnings) })),
  clear: () => set({ attentionId: null, form: EMPTY_FORM, confirmations: {} }),
}));
