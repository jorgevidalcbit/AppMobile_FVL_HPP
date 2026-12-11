/**
 * Route of P-06 «Severidad y estadio» (HU-07): it opens on top of P-05 from «Ver severidad», under
 * the persistent header of the attention. The screen reads the stage again every time it gets the
 * focus back. «Iniciar manejo inmediato» opens the management (provisional until HU-11);
 * «Volver al resultado» goes back to P-05 (the stack has no native header and no swipe back). The
 * consultation aids of HU-08 open their own route on top of P-06, so «Volver» comes back here.
 *
 * @author Jorge Vidal Orozco
 * @version 2.1.0
 */

import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState, type ReactElement } from 'react';

import type { ShockAid } from '../../../src/features/atencion';
import { useAuthStore } from '../../../src/features/authentication';
import { SeverityScreen } from '../../../src/features/evaluacion';

const first = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? (value[0] ?? '') : (value ?? '');

export default function SeverityRoute(): ReactElement {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const attentionId = first(params.id);
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const [focusCount, setFocusCount] = useState(0);

  useFocusEffect(
    useCallback(() => {
      setFocusCount((count) => count + 1);
    }, []),
  );

  const startManagement = useCallback((): void => {
    router.push(`/atencion/${attentionId}/manejo`);
  }, [attentionId]);
  const openAid = useCallback(
    (aid: ShockAid): void => {
      router.push(`/atencion/${attentionId}/ayuda?tipo=${aid}`);
    },
    [attentionId],
  );
  const registerWeight = useCallback((): void => {
    router.push(`/atencion/${attentionId}/paciente?modo=editar`);
  }, [attentionId]);
  // P-06 se abre encima de P-05; si se abrió sola, se abre el resultado.
  const back = useCallback((): void => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(`/atencion/${attentionId}/resultado`);
    }
  }, [attentionId]);

  return (
    <SeverityScreen
      attentionId={attentionId}
      userId={userId}
      refreshKey={focusCount.toString()}
      onStartManagement={startManagement}
      onOpenAid={openAid}
      onRegisterWeight={registerWeight}
      onBack={back}
    />
  );
}
