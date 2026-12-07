/**
 * Provisional route after the ABCDE (HU-14): «Continuar» of P-08 opens it. The control of the bleeding
 * and the referral (P-12) are HU-18, which replaces this route; until then it says so and goes back to
 * the ABCDE.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { router, useLocalSearchParams } from 'expo-router';
import type { ReactElement } from 'react';

import { ControlPendingScreen } from '../../../src/features/manejo';

const first = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? (value[0] ?? '') : (value ?? '');

export default function ControlRoute(): ReactElement {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const attentionId = first(params.id);

  const back = (): void => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(`/atencion/${attentionId}/abcde`);
    }
  };

  return <ControlPendingScreen onBack={back} />;
}
