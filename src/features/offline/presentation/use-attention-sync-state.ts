/**
 * Visible synchronization state of one attention. It reads when mounted and
 * again each time the outbox status changes (a save, a cycle, a retry), and
 * when the session needs to sign in again.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { useEffect, useState } from 'react';

import type { SyncVisibleState } from '../domain/sync-state';
import { getOfflineServices } from '../infrastructure/offline-services';

export const useAttentionSyncState = (
  attentionId: string,
  requiresReauth: boolean,
): SyncVisibleState | null => {
  const [state, setState] = useState<SyncVisibleState | null>(null);

  useEffect(() => {
    let active = true;
    const services = getOfflineServices();
    const read = (): void => {
      // Si la base no abre, el indicador simplemente no aparece; el error no es de esta pantalla.
      void services
        .syncStateOf(attentionId, requiresReauth)
        .then((next) => {
          if (active) {
            setState(next);
          }
        })
        .catch(() => undefined);
    };
    read();
    const unsubscribe = services.subscribeStatus(read);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [attentionId, requiresReauth]);

  return state;
};
