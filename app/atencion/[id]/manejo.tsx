/**
 * Route of the immediate management (P-07, HU-11): «Iniciar manejo inmediato» of P-06 and the stage
 * change of the evaluation open it. «Iniciar ABCDE» opens the ABCDE route and «Volver al estadio»
 * goes back to P-06. Each save asks for a sync pass after it commits.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import { router, useLocalSearchParams } from 'expo-router';
import type { ReactElement } from 'react';

import { useAuthStore, useRequestSync } from '../../../src/features/authentication';
import { ManagementScreen } from '../../../src/features/manejo';

const first = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? (value[0] ?? '') : (value ?? '');

export default function ManagementRoute(): ReactElement {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const attentionId = first(params.id);
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const requestSync = useRequestSync('after-save');

  const back = (): void => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(`/atencion/${attentionId}/severidad`);
    }
  };

  return (
    <ManagementScreen
      attentionId={attentionId}
      userId={userId}
      onStartAbcde={() => {
        router.push(`/atencion/${attentionId}/abcde`);
      }}
      onBack={back}
      onOpenAlertSettings={() => {
        router.push('/atencion/avisos');
      }}
      requestSync={requestSync}
    />
  );
}
