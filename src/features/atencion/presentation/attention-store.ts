/**
 * In-memory state of the attention on screen: which attention is open, a counter that says the list
 * of open attentions changed, and (HU-06) the two short-lived facts of a reevaluation: the screen it
 * was started from and the notice the rules gave when it was saved. SQLite is the source of truth;
 * nothing clinical is kept here (a notice is a sentence of the rules, not a measurement), so a
 * restart loses nothing (the open attentions are offered again from the database).
 *
 * @author Jorge Vidal Orozco
 * @version 1.2.0
 */

import { create } from 'zustand';

// De dónde se empezó una reevaluación: la ruta a la que se vuelve y la pantalla del motor que las
// reglas R-RE-02 y R-RE-03 usan como retorno.
export type ReevaluationOrigin = {
  readonly attentionId: string;
  readonly route: string;
  readonly screen: string;
};

// Aviso del motor al guardar una reevaluación (MSG-12 o MSG-11): se lee una vez y se cierra.
export type AttentionNotice = {
  readonly attentionId: string;
  readonly text: string;
};

type AttentionState = {
  readonly currentAttentionId: string | null;
  // Sube cada vez que se crea o cambia una atención, para que el inicio vuelva a leer su lista.
  readonly listVersion: number;
  readonly reevaluation: ReevaluationOrigin | null;
  readonly notice: AttentionNotice | null;
  readonly open: (attentionId: string) => void;
  readonly leave: () => void;
  readonly touchList: () => void;
  readonly beginReevaluation: (origin: ReevaluationOrigin) => void;
  readonly endReevaluation: () => void;
  readonly showNotice: (notice: AttentionNotice) => void;
  readonly dismissNotice: () => void;
};

export const useAttentionStore = create<AttentionState>()((set) => ({
  currentAttentionId: null,
  listVersion: 0,
  reevaluation: null,
  notice: null,
  open: (attentionId) => set({ currentAttentionId: attentionId }),
  leave: () => set({ currentAttentionId: null, reevaluation: null, notice: null }),
  touchList: () => set((state) => ({ listVersion: state.listVersion + 1 })),
  beginReevaluation: (origin) => set({ reevaluation: origin }),
  endReevaluation: () => set({ reevaluation: null }),
  showNotice: (notice) => set({ notice }),
  dismissNotice: () => set({ notice: null }),
}));
