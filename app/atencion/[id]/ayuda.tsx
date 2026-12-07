/**
 * Route of a consultation aid of P-06 (HU-08): `/atencion/{id}/ayuda?tipo=…` opens the wheel of the
 * shock index, the shock table or «Gases arteriales» on top of P-06, so «Volver» comes back to it and
 * nothing the person had typed is lost (CA-08.3). An unknown `tipo` opens P-06 instead. The aid is
 * packaged in the app: it is the same without network (CA-08.5).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useCallback, type ReactElement } from 'react';

import { isShockAid } from '../../../src/features/atencion';
import { AidScreen } from '../../../src/features/evaluacion';

const first = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? (value[0] ?? '') : (value ?? '');

export default function AidRoute(): ReactElement {
  const params = useLocalSearchParams<{ id?: string | string[]; tipo?: string | string[] }>();
  const attentionId = first(params.id);
  const kind = first(params.tipo);

  const back = useCallback((): void => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(`/atencion/${attentionId}/severidad`);
    }
  }, [attentionId]);

  if (!isShockAid(kind)) {
    return <Redirect href={`/atencion/${attentionId}/severidad`} />;
  }
  return <AidScreen aid={kind} onBack={back} />;
}
