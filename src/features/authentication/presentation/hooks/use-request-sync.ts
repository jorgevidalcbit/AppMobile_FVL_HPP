/**
 * Lets a screen ask for a synchronization pass without knowing how it runs:
 * the manual «Sincronizar ahora» and the pass after a save. Both skip the
 * minimum interval of the automatic triggers.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { useCallback } from 'react';

import type { SyncReason } from '../../../../core/sync/sync-runner';
import { getAuthServices } from '../../infrastructure/auth-services';

export const useRequestSync = (reason: Extract<SyncReason, 'manual' | 'after-save'> = 'manual') =>
  useCallback((): void => {
    try {
      getAuthServices().requestSync(reason);
    } catch {
      // Con configuración inválida no hay sesión con la que enviar; la pantalla de error ya lo explica.
    }
  }, [reason]);
