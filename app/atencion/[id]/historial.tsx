/**
 * Route of P-13 «Historial de mediciones» (E-09): the header action «Historial» opens it on top of
 * whatever screen of the attention is on screen, so «Volver» goes back to that screen and the person
 * keeps their place (a draft in progress stays in memory). The screen reads again every time it gets
 * the focus back. Without anything underneath, «Volver» opens the summary of the attention.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState, type ReactElement } from 'react';

import { useAuthStore } from '../../../src/features/authentication';
import { HistoryScreen } from '../../../src/features/evaluacion';

const first = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? (value[0] ?? '') : (value ?? '');

export default function HistoryRoute(): ReactElement {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const attentionId = first(params.id);
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const [focusCount, setFocusCount] = useState(0);

  useFocusEffect(
    useCallback(() => {
      setFocusCount((count) => count + 1);
    }, []),
  );

  const back = useCallback((): void => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(`/atencion/${attentionId}`);
    }
  }, [attentionId]);

  return (
    <HistoryScreen
      attentionId={attentionId}
      userId={userId}
      refreshKey={focusCount.toString()}
      onBack={back}
    />
  );
}
