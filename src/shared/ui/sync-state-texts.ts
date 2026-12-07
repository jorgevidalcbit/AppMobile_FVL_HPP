/**
 * Texts of the visible sync states (design §3.4). They live apart from the badge component so that
 * the header, the sync indicator and their tests share one source without loading the interface.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

export type SyncBadgeState = 'saved' | 'pending' | 'synced' | 'error' | 'conflict';

export const SYNC_STATE_TEXTS: Readonly<Record<SyncBadgeState, string>> = {
  saved: 'Guardado en este equipo',
  pending: 'Pendiente de enviar',
  synced: 'Sincronizado',
  error: 'No se pudo enviar. Reintentar',
  conflict: 'Conflicto con otra versión. Sus datos están a salvo',
};
