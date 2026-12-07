/**
 * Route of P-05 «Resultado del diagnóstico»: it opens on top of the summary of the attention after
 * confirming an evaluation (when the rules engine decides P-05) and from «Ver resultado» in the
 * summary. «Ver severidad» goes to the severity and stage P-06 (HU-07); «Reevaluar» and
 * «Evaluación clínica» open P-03 with an empty draft (a reevaluation remembers P-05 as its origin,
 * HU-06); closing the attention (MSG-31) leaves to the
 * home. The screen reads again every time it gets the focus back. The session gives the user and the
 * pass of synchronization to request after saving. «Volver al resumen» goes back to the summary
 * (the stack has no native header and no swipe back).
 *
 * @author Jorge Vidal Orozco
 * @version 1.3.0
 */

import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState, type ReactElement } from 'react';

import { originOf, useAttentionStore } from '../../../src/features/atencion';
import { useAuthStore, useRequestSync } from '../../../src/features/authentication';
import { DiagnosisScreen, useEvaluationDraftStore } from '../../../src/features/evaluacion';

const first = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? (value[0] ?? '') : (value ?? '');

export default function DiagnosisRoute(): ReactElement {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const attentionId = first(params.id);
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const requestSync = useRequestSync('after-save');
  const [focusCount, setFocusCount] = useState(0);

  useFocusEffect(
    useCallback(() => {
      setFocusCount((count) => count + 1);
    }, []),
  );

  const viewSeverity = useCallback((): void => {
    router.push(`/atencion/${attentionId}/severidad`);
  }, [attentionId]);
  // Una medición nueva empieza con el borrador vacío (D4-10).
  const evaluate = useCallback((): void => {
    useEvaluationDraftStore.getState().clear();
    useAttentionStore
      .getState()
      .beginReevaluation(originOf(attentionId, `/atencion/${attentionId}/resultado`));
    router.push(`/atencion/${attentionId}/evaluacion`);
  }, [attentionId]);
  // P-05 se abre encima del resumen; si se abrió sola, se abre el resumen.
  const back = useCallback((): void => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(`/atencion/${attentionId}`);
    }
  }, [attentionId]);
  // Cerrada la atención no queda nada que hacer en ella: se vuelve al inicio.
  const closed = useCallback((): void => {
    if (router.canDismiss()) {
      router.dismissAll();
    }
    router.replace('/dashboard');
  }, []);

  return (
    <DiagnosisScreen
      attentionId={attentionId}
      userId={userId}
      refreshKey={focusCount.toString()}
      onViewSeverity={viewSeverity}
      onEvaluate={evaluate}
      onBack={back}
      onClosed={closed}
      requestSync={requestSync}
    />
  );
}
