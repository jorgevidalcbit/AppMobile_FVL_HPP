/**
 * Route of the management of the stage, provisional (HU-07): it opens on top of P-06 from
 * «Iniciar manejo inmediato» and only says that the management comes with a later story. «Volver»
 * goes back to P-06; if the route was opened by itself, it opens the severity.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, type ReactElement } from 'react';

import { ManagementPendingScreen } from '../../../src/features/evaluacion';

const first = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? (value[0] ?? '') : (value ?? '');

export default function ManagementRoute(): ReactElement {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const attentionId = first(params.id);

  const back = useCallback((): void => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(`/atencion/${attentionId}/severidad`);
    }
  }, [attentionId]);

  return <ManagementPendingScreen onBack={back} />;
}
