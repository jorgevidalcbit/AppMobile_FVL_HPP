/**
 * State of P-13 «Historial de mediciones» (E-09): reads the history the service calculates from the
 * saved measurements, once when it opens and each time `refreshKey` changes or `reload` is called.
 * It only reads: nothing is saved and it works the same without a network. «Loading» is not stored:
 * it is what the hook says while the last answer was not read for the current key, so no effect sets
 * state synchronously.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  getEvaluationServices,
  type EvaluationServices,
  type HistoryView,
} from '../../../atencion';

export type HistoryServices = Pick<EvaluationServices, 'loadHistory'>;

export type HistoryErrorKind = 'not-found' | 'rules' | 'read';

export type HistoryState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly view: HistoryView }
  | { readonly status: 'error'; readonly kind: HistoryErrorKind };

type Loaded = {
  readonly key: string;
  readonly state: Exclude<HistoryState, { readonly status: 'loading' }>;
};

export type UseHistoryInput = {
  readonly attentionId: string;
  readonly userId: string | null;
  readonly refreshKey?: string;
  // Solo para pruebas.
  readonly services?: HistoryServices;
};

export const useHistory = ({
  attentionId,
  userId,
  refreshKey = '',
  services,
}: UseHistoryInput): { readonly state: HistoryState; readonly reload: () => void } => {
  const api = useMemo<HistoryServices>(() => services ?? getEvaluationServices(), [services]);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [version, setVersion] = useState(0);
  // Cada lectura nueva (otra atención, otro usuario, otro foco o «Reintentar») tiene su clave.
  const key = `${attentionId}|${userId ?? ''}|${refreshKey}|${version.toString()}`;

  useEffect(() => {
    let active = true;
    api
      .loadHistory(attentionId, userId ?? '')
      .then((result) => {
        if (!active) {
          return;
        }
        if (result.ok) {
          setLoaded({ key, state: { status: 'ready', view: result.view } });
        } else {
          setLoaded({
            key,
            state: {
              status: 'error',
              kind: result.error === 'REGLAS_NO_DISPONIBLES' ? 'rules' : 'not-found',
            },
          });
        }
      })
      // Si la base no abre, se dice que no se pudo leer y se ofrece reintentar.
      .catch(() => {
        if (active) {
          setLoaded({ key, state: { status: 'error', kind: 'read' } });
        }
      });
    return () => {
      active = false;
    };
  }, [api, attentionId, userId, key]);

  // Mientras no haya respuesta para esta clave, se está leyendo.
  const state: HistoryState =
    loaded !== null && loaded.key === key ? loaded.state : { status: 'loading' };

  const reload = useCallback((): void => {
    setVersion((current) => current + 1);
  }, []);

  return { state, reload };
};
