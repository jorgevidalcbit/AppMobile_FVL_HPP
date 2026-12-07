/**
 * Route of P-04 «Resumen antes de confirmar»: it reads the draft that P-03 left in memory.
 * «Corregir datos» goes back to P-03 with everything it had; «Confirmar» saves the measurement and
 * leaves to the summary of the attention and, when the rules engine decides P-05, on top of it the
 * diagnosis result (HU-04). A reevaluation (HU-06) goes back to the screen it started from, or to the
 * management when the stage went up. The session gives the user and the pass of synchronization to
 * request after saving.
 *
 * @author Jorge Vidal Orozco
 * @version 1.2.0
 */

import { router, useLocalSearchParams } from 'expo-router';
import type { ReactElement } from 'react';

import { useAttentionStore } from '../../../../src/features/atencion';
import { useAuthStore, useRequestSync } from '../../../../src/features/authentication';
import { EvaluationSummaryScreen } from '../../../../src/features/evaluacion';

const first = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? (value[0] ?? '') : (value ?? '');

export default function EvaluationSummaryRoute(): ReactElement {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const attentionId = first(params.id);
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const requestSync = useRequestSync('after-save');

  // Con P-03 debajo se vuelve a ella; si se abrió sola, se abre P-03 (el borrador vacío lo dice).
  const correct = (): void => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(`/atencion/${attentionId}/evaluacion`);
    }
  };
  // Se guardó: la pila queda en el resumen de la atención y, si el motor decidió P-05, el resultado
  // va encima (D4-12); atrás en el resultado lleva al resumen. Con cualquier otra pantalla, al resumen.
  const confirmed = (next: string): void => {
    const screenId = next.replace(/-/g, '');
    const origin = useAttentionStore.getState().reevaluation;
    useAttentionStore.getState().endReevaluation();
    // El estadio subió (R-RE-01): el manejo del estadio nuevo, sobre el resumen de la atención.
    if (screenId === 'P07') {
      if (router.canDismiss()) {
        router.dismissAll();
      }
      router.replace(`/atencion/${attentionId}`);
      router.push(`/atencion/${attentionId}/manejo`);
      return;
    }
    // Una reevaluación vuelve a la pantalla de la que salió (R-RE-02, R-RE-03); P-03 y P-04 se cierran.
    if (
      origin !== null &&
      origin.attentionId === attentionId &&
      origin.screen.replace(/-/g, '') === screenId
    ) {
      router.dismissTo(origin.route);
      return;
    }
    if (router.canDismiss()) {
      router.dismissAll();
    }
    router.replace(`/atencion/${attentionId}`);
    if (screenId === 'P05') {
      router.push(`/atencion/${attentionId}/resultado`);
    }
  };

  return (
    <EvaluationSummaryScreen
      attentionId={attentionId}
      userId={userId}
      requestSync={requestSync}
      onConfirmed={confirmed}
      onCorrect={correct}
    />
  );
}
