/**
 * Route of the ABCDE (P-08, HU-14): «Iniciar ABCDE» of P-07 opens it. «Continuar» never waits for a
 * step and opens the next screen (provisional until HU-18); «Volver al manejo» goes back to P-07. Each
 * save asks for a sync pass after it commits.
 *
 * @author Jorge Vidal Orozco
 * @version 2.0.0
 */

import { router, useLocalSearchParams } from 'expo-router';
import type { ReactElement } from 'react';

import { useAuthStore, useRequestSync } from '../../../src/features/authentication';
import { AbcdeScreen } from '../../../src/features/manejo';

const first = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? (value[0] ?? '') : (value ?? '');

export default function AbcdeRoute(): ReactElement {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const attentionId = first(params.id);
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const requestSync = useRequestSync('after-save');

  const back = (): void => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(`/atencion/${attentionId}/manejo`);
    }
  };

  return (
    <AbcdeScreen
      attentionId={attentionId}
      userId={userId}
      onContinue={() => {
        router.push(`/atencion/${attentionId}/control`);
      }}
      onBack={back}
      requestSync={requestSync}
    />
  );
}
