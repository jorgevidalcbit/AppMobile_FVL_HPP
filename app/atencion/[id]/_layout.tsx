/**
 * Layout of one attention: the persistent header P-00 above the screens, outside the scrolling
 * area, which disappears when the attention is closed. The sync state comes from the offline
 * feature and the session tells whether the user must sign in again. It also gives the header
 * actions their meaning (HU-06, E-09): «Reevaluar» opens a new evaluation remembering the screen it
 * was pressed on, and «Historial» opens P-13 on top of it.
 *
 * @author Jorge Vidal Orozco
 * @version 1.2.0
 */

import { router, useLocalSearchParams, usePathname } from 'expo-router';
import { useCallback, type ReactElement } from 'react';

import {
  AttentionShell,
  isEvaluationRoute,
  originOf,
  useAttentionStore,
  type HeaderAction,
} from '../../../src/features/atencion';
import { useAuthStore } from '../../../src/features/authentication';
import { useEvaluationDraftStore } from '../../../src/features/evaluacion';
import { useAttentionSyncState, useOutboxStatus } from '../../../src/features/offline';

export default function AttentionLayout(): ReactElement {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const attentionId = Array.isArray(params.id) ? (params.id[0] ?? '') : (params.id ?? '');
  const pathname = usePathname();
  const requiresReauth = useAuthStore((state) => state.syncStatus === 'reauth-required');
  const syncState = useAttentionSyncState(attentionId, requiresReauth);
  const outbox = useOutboxStatus();
  const refreshKey = `${outbox.pending}-${outbox.sending}-${outbox.failed}-${outbox.conflict}-${outbox.isSyncing}`;

  const onAction = useCallback(
    (action: HeaderAction): void => {
      if (action === 'history') {
        if (!pathname.endsWith('/historial')) {
          router.push(`/atencion/${attentionId}/historial`);
        }
        return;
      }
      // Con una evaluación en curso no se abre otra encima; el historial sí se puede consultar.
      if (action === 'reevaluate' && !isEvaluationRoute(pathname)) {
        useEvaluationDraftStore.getState().clear();
        useAttentionStore.getState().beginReevaluation(originOf(attentionId, pathname));
        router.push(`/atencion/${attentionId}/evaluacion`);
      }
    },
    [attentionId, pathname],
  );

  return (
    <AttentionShell
      attentionId={attentionId}
      syncState={syncState}
      refreshKey={refreshKey}
      onAction={onAction}
    />
  );
}
