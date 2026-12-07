/**
 * Route of P-03 «Evaluación clínica»: it opens right after the patient data are saved and from the
 * summary of the attention while there is no evaluation. The draft lives in memory (it survives
 * going to P-04 and coming back); «Volver» throws it away and leaves to the summary, or to the
 * screen a reevaluation started from (HU-06). The module never imports the session: the route gives
 * it the user.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import { router, useLocalSearchParams } from 'expo-router';
import type { ReactElement } from 'react';

import { useAttentionStore } from '../../../src/features/atencion';
import { useAuthStore } from '../../../src/features/authentication';
import { EvaluationScreen, useEvaluationDraftStore } from '../../../src/features/evaluacion';

const first = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? (value[0] ?? '') : (value ?? '');

export default function EvaluationRoute(): ReactElement {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const attentionId = first(params.id);
  const userId = useAuthStore((state) => state.user?.id ?? null);

  const toReview = (): void => {
    router.push(`/atencion/${attentionId}/evaluacion/resumen`);
  };
  // Se descarta el borrador y se vuelve al resumen de la atención, esté debajo o no; una reevaluación
  // vuelve a la pantalla de la que salió.
  const leave = (): void => {
    useEvaluationDraftStore.getState().clear();
    const origin = useAttentionStore.getState().reevaluation;
    useAttentionStore.getState().endReevaluation();
    if (origin !== null && origin.attentionId === attentionId) {
      router.dismissTo(origin.route);
      return;
    }
    if (router.canDismiss()) {
      router.dismissAll();
    }
    router.replace(`/atencion/${attentionId}`);
  };

  return (
    <EvaluationScreen
      attentionId={attentionId}
      userId={userId}
      onReviewed={toReview}
      onCancel={leave}
    />
  );
}
