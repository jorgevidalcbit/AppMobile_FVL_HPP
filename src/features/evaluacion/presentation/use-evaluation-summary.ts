/**
 * State of P-04 «Resumen antes de confirmar» (HU-03): it reads the draft that P-03 left in the
 * store, shows it with the live shock index and confirms it. «Confirmar» saves ONE immutable
 * measurement and its pending operation in one transaction (CA-03.12); a failed save keeps the draft
 * so it can be retried; a double tap saves once. After saving, the draft is cleared and the sync pass
 * is asked. A reevaluation (HU-06) hands the rules the screen it started from, and the notice the
 * rules give back (MSG-12 or MSG-11) is left for the header to say.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  formatIC,
  getEvaluationServices,
  isValidIC,
  useAttentionStore,
  type AttentionError,
  type ConfirmResult,
  type EvaluationDraft,
  type EvaluationServices,
} from '../../atencion';
import { useEvaluationDraftStore } from './evaluation-draft-store';
import { draftOfForm, EMPTY_FORM } from './evaluation-form';
import { EVALUATION_TEXTS, saveErrorMessage } from './evaluation-texts';

export type EvaluationSummaryServices = Pick<
  EvaluationServices,
  'previewShockIndex' | 'confirmEvaluation'
>;

export type UseEvaluationSummaryInput = {
  readonly attentionId: string;
  readonly userId: string | null;
  // La evaluación quedó guardada; `next` es la pantalla que decidió el motor.
  readonly onConfirmed: (next: string) => void;
  // Pide una pasada de sincronización; se invoca después de guardar.
  readonly requestSync?: () => void;
  // Solo para pruebas.
  readonly services?: EvaluationSummaryServices;
};

export type EvaluationSummaryState = {
  // `empty`: no hay un borrador de esta atención (se abrió la ruta sin pasar por P-03).
  readonly status: 'empty' | 'ready';
  readonly draft: EvaluationDraft;
  readonly shockIndex: string | null;
  readonly saving: boolean;
  readonly error: string | null;
  readonly confirm: () => Promise<void>;
};

type FailureCode = AttentionError | 'REGLAS_NO_DISPONIBLES' | 'EVALUACION_INVALIDA';

const FAILURE_MESSAGES: Readonly<Record<FailureCode, string>> = {
  ATENCION_NO_ENCONTRADA: EVALUATION_TEXTS.notFound,
  ATENCION_CERRADA: EVALUATION_TEXTS.closed,
  DATOS_PACIENTE_INCOMPLETOS: EVALUATION_TEXTS.patientDataMissing,
  LIMITE_DE_MEDICIONES: EVALUATION_TEXTS.limitReached,
  REGLAS_NO_DISPONIBLES: EVALUATION_TEXTS.rulesUnavailable,
  EVALUACION_INVALIDA: EVALUATION_TEXTS.invalid,
};

export const failureMessage = (result: Extract<ConfirmResult, { ok: false }>): string =>
  FAILURE_MESSAGES[result.error];

export const useEvaluationSummary = ({
  attentionId,
  userId,
  onConfirmed,
  requestSync,
  services,
}: UseEvaluationSummaryInput): EvaluationSummaryState => {
  const api = useMemo<EvaluationSummaryServices>(
    () => services ?? getEvaluationServices(),
    [services],
  );
  const owned = useEvaluationDraftStore((state) => state.attentionId === attentionId);
  const form = useEvaluationDraftStore((state) =>
    state.attentionId === attentionId ? state.form : EMPTY_FORM,
  );
  const [saving, setSaving] = useState(false);
  // El borrador que se guardó: tras guardar, el borrador se borra y la pantalla no debe parpadear
  // con «no hay evaluación» mientras la navegación termina.
  const [savedDraft, setSavedDraft] = useState<EvaluationDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const { draft } = useMemo(() => draftOfForm(form), [form]);
  const hasData = owned && draft.bleedingMl !== null && draft.systolic !== null;
  const ready = hasData || savedDraft !== null;
  const shown = hasData ? draft : (savedDraft ?? draft);
  const shockValue = api.previewShockIndex(shown.heartRate, shown.systolic);
  const shockIndex = shockValue !== null && isValidIC(shockValue) ? formatIC(shockValue) : null;

  const confirm = useCallback(async (): Promise<void> => {
    if (inFlight.current || !hasData) {
      return;
    }
    inFlight.current = true;
    setSaving(true);
    setError(null);
    let succeeded = false;
    try {
      const { confirmations } = useEvaluationDraftStore.getState();
      // De dónde se empezó una reevaluación (HU-06); la primera evaluación no tiene origen.
      const origin = useAttentionStore.getState().reevaluation;
      const returnScreen =
        origin !== null && origin.attentionId === attentionId ? origin.screen : null;
      const result = await api.confirmEvaluation(
        { attentionId, userId: userId ?? '', draft, confirmations, returnScreen },
        requestSync,
      );
      if (result.ok) {
        succeeded = true;
        const notice = result.notices[0];
        if (notice !== undefined) {
          useAttentionStore.getState().showNotice({ attentionId, text: notice.text });
        }
        if (mounted.current) {
          setSavedDraft(draft);
        }
        useEvaluationDraftStore.getState().clear();
        // El inicio vuelve a leer su lista de atenciones abiertas.
        useAttentionStore.getState().touchList();
        onConfirmed(result.next);
      } else if (mounted.current) {
        setError(failureMessage(result));
      }
    } catch (failure) {
      if (mounted.current) {
        setError(saveErrorMessage(failure));
      }
    } finally {
      inFlight.current = false;
      // Guardada: los botones siguen deshabilitados hasta que la navegación cierra la pantalla.
      if (mounted.current && !succeeded) {
        setSaving(false);
      }
    }
  }, [api, attentionId, draft, hasData, onConfirmed, requestSync, userId]);

  return { status: ready ? 'ready' : 'empty', draft: shown, shockIndex, saving, error, confirm };
};
