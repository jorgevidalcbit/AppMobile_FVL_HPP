/**
 * Memory of the sync notice: it is shown when the state of the attention needs
 * attention (error or conflict), can be dismissed, and is not shown again for
 * the same state — only when the state changes to another one that needs
 * attention. Pure, so the rule is tested without rendering.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { SyncVisibleState } from '../domain/sync-state';

export const NOTIFIABLE_STATES: readonly SyncVisibleState[] = ['error', 'conflict'];

export type SyncNoticeMemory = {
  // Último estado visto; cambiar de estado rehabilita el aviso.
  readonly lastState: SyncVisibleState | null;
  readonly dismissed: boolean;
};

export const INITIAL_NOTICE_MEMORY: SyncNoticeMemory = { lastState: null, dismissed: false };

export const isNotifiable = (state: SyncVisibleState | null): state is SyncVisibleState =>
  state !== null && NOTIFIABLE_STATES.includes(state);

// El mismo estado no reabre un aviso cerrado; otro estado sí.
export const observeState = (
  memory: SyncNoticeMemory,
  state: SyncVisibleState | null,
): SyncNoticeMemory =>
  state === memory.lastState ? memory : { lastState: state, dismissed: false };

export const dismissNotice = (memory: SyncNoticeMemory): SyncNoticeMemory => ({
  ...memory,
  dismissed: true,
});

export const shouldShowNotice = (
  memory: SyncNoticeMemory,
  state: SyncVisibleState | null,
): boolean => isNotifiable(state) && !(memory.lastState === state && memory.dismissed);
