/**
 * User-facing texts of the sync indicators, in Spanish.
 *
 * @author Juan David Romero
 * @version 1.2.0
 */

import { errorMessage } from '../../../core/errors/error-catalog';
import { SYNC_STATE_TEXTS } from '../../../shared/ui/sync-state-texts';
import type { SyncVisibleState } from '../domain/sync-state';

const changes = (count: number): string => (count === 1 ? '1 cambio' : `${count} cambios`);

export const pendingChangesMessage = (count: number): string =>
  `Tienes ${count === 1 ? '1 cambio pendiente' : `${count} cambios pendientes`} por sincronizar.`;

export const syncingChangesMessage = (count: number): string => `Sincronizando ${changes(count)}…`;

export const failedChangesMessage = (count: number): string =>
  `${count === 1 ? '1 cambio no se pudo' : `${count} cambios no se pudieron`} enviar.`;

export const conflictChangesMessage = (count: number): string =>
  `${count === 1 ? '1 atención tiene' : `${count} atenciones tienen`} un conflicto con el servidor. Tus datos siguen guardados en este dispositivo.`;

// Los textos del diseño (§3.4) viven en `shared/ui`: la cabecera y este indicador dicen lo mismo.
export const SYNC_STATE_LABELS: Readonly<Record<SyncVisibleState, string>> = SYNC_STATE_TEXTS;

// Avisos de los estados que piden atención. Nunca bloquean ni dicen que se perdió algo.
export const SYNC_NOTICE_MESSAGES: Readonly<Partial<Record<SyncVisibleState, string>>> = {
  error:
    'No se pudo sincronizar esta atención. Tus datos están guardados en este dispositivo; puedes reintentar.',
  conflict:
    'Otro dispositivo cambió esta atención. Tus datos siguen guardados aquí y no se sobrescribió nada en el servidor.',
};

export const SYNC_NOW_LABEL = 'Sincronizar ahora';
export const RETRY_LABEL = 'Reintentar';
export const DISMISS_LABEL = 'Cerrar aviso';

// N-28: se creó una base nueva y los datos anteriores se conservan para soporte.
export const RECOVERY_NOTICE_MESSAGE = errorMessage('N-28');
