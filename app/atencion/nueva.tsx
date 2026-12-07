/**
 * Route of P-01 «Nivel de complejidad»: where an attention starts. The session gives the user and
 * the pass of synchronization to request after saving; the feature never imports the session.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import { router } from 'expo-router';
import type { ReactElement } from 'react';

import { NewAttentionScreen } from '../../src/features/atencion';
import { useAuthStore, useRequestSync } from '../../src/features/authentication';

// La atención recién creada abre P-02 (datos de la paciente); sin botón atrás a P-01.
const startedAttention = (attentionId: string): void =>
  router.replace(`/atencion/${attentionId}/paciente`);

const backToHome = (): void => {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace('/dashboard');
  }
};

export default function NewAttentionRoute(): ReactElement {
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const requestSync = useRequestSync('after-save');
  return (
    <NewAttentionScreen
      userId={userId}
      requestSync={requestSync}
      onStarted={startedAttention}
      onCancel={backToHome}
    />
  );
}
