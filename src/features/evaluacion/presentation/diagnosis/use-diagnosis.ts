/**
 * State of P-05 «Resultado del diagnóstico» (HU-04): reads the result the service calculates from the
 * saved measurements, once when it opens and each time `refreshKey` changes or `reload` is called.
 * It only reads: nothing is saved and no screen decides the result. «Loading» is not stored: it is
 * what the hook says while the last answer was not read for the current key, so no effect sets
 * state synchronously.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.1
 */

import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  getEvaluationServices,
  type DiagnosisView,
  type EvaluationServices,
} from '../../../atencion';

export type DiagnosisServices = Pick<EvaluationServices, 'loadDiagnosis'>;

export type DiagnosisErrorKind = 'not-found' | 'rules' | 'read';

export type DiagnosisState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly view: DiagnosisView }
  | { readonly status: 'error'; readonly kind: DiagnosisErrorKind };

type Loaded = {
  readonly key: string;
  readonly state: Exclude<DiagnosisState, { readonly status: 'loading' }>;
};

export type UseDiagnosisInput = {
  readonly attentionId: string;
  readonly userId: string | null;
  readonly refreshKey?: string;
  // Solo para pruebas.
  readonly services?: DiagnosisServices;
};

export const useDiagnosis = ({
  attentionId,
  userId,
  refreshKey = '',
  services,
}: UseDiagnosisInput): { readonly state: DiagnosisState; readonly reload: () => void } => {
  const api = useMemo<DiagnosisServices>(() => services ?? getEvaluationServices(), [services]);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [version, setVersion] = useState(0);
  // Cada lectura nueva (otra atención, otro usuario, otro foco o «Reintentar») tiene su clave.
  const key = `${attentionId}|${userId ?? ''}|${refreshKey}|${version.toString()}`;

  useEffect(() => {
    let active = true;
    api
      .loadDiagnosis(attentionId, userId ?? '')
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
  const state: DiagnosisState =
    loaded !== null && loaded.key === key ? loaded.state : { status: 'loading' };

  const reload = useCallback((): void => {
    setVersion((current) => current + 1);
  }, []);

  return { state, reload };
};
