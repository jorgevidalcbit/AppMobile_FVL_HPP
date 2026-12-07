/**
 * State of the closing of an attention from P-05 (HU-04, MSG-31): `confirmClose` asks the service to
 * close it; the rules engine decides whether it may (only with «No cumple») and the closing is saved
 * with its pending operation in one transaction. A double tap closes once; a refusal or a failure
 * keeps the attention open and says why; after closing the home list is read again and the sync pass
 * is asked.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  getEvaluationServices,
  useAttentionStore,
  type CloseResult,
  type EvaluationServices,
} from '../../../atencion';
import { closeErrorMessage, DIAGNOSIS_TEXTS } from './diagnosis-texts';

export type CloseAttentionServices = Pick<EvaluationServices, 'closeAttention'>;

export type UseCloseAttentionInput = {
  readonly attentionId: string;
  readonly userId: string | null;
  // La atención quedó cerrada y guardada.
  readonly onClosed: () => void;
  // Pide una pasada de sincronización; se invoca después de guardar.
  readonly requestSync?: () => void;
  // Solo para pruebas.
  readonly services?: CloseAttentionServices;
};

export type CloseAttentionState = {
  readonly closing: boolean;
  readonly error: string | null;
  readonly confirmClose: () => Promise<void>;
  readonly clearError: () => void;
};

const FAILURE_MESSAGES: Readonly<Record<Extract<CloseResult, { ok: false }>['error'], string>> = {
  ATENCION_NO_ENCONTRADA: DIAGNOSIS_TEXTS.notFound,
  ATENCION_CERRADA: DIAGNOSIS_TEXTS.alreadyClosed,
  CIERRE_NO_PERMITIDO: DIAGNOSIS_TEXTS.closeNotAllowed,
  REGLAS_NO_DISPONIBLES: DIAGNOSIS_TEXTS.rulesUnavailable,
};

export const useCloseAttention = ({
  attentionId,
  userId,
  onClosed,
  requestSync,
  services,
}: UseCloseAttentionInput): CloseAttentionState => {
  const api = useMemo<CloseAttentionServices>(
    () => services ?? getEvaluationServices(),
    [services],
  );
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const confirmClose = useCallback(async (): Promise<void> => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setClosing(true);
    setError(null);
    let succeeded = false;
    try {
      const result = await api.closeAttention({ attentionId, userId: userId ?? '' }, requestSync);
      if (result.ok) {
        succeeded = true;
        // El inicio vuelve a leer su lista de atenciones abiertas.
        useAttentionStore.getState().touchList();
        onClosed();
      } else if (mounted.current) {
        setError(FAILURE_MESSAGES[result.error]);
      }
    } catch (failure) {
      if (mounted.current) {
        setError(closeErrorMessage(failure));
      }
    } finally {
      inFlight.current = false;
      // Cerrada: el botón sigue deshabilitado hasta que la navegación cierra la pantalla.
      if (mounted.current && !succeeded) {
        setClosing(false);
      }
    }
  }, [api, attentionId, onClosed, requestSync, userId]);

  const clearError = useCallback((): void => {
    setError(null);
  }, []);

  return { closing, error, confirmClose, clearError };
};
