/**
 * Route `/atencion/avisos`: the settings of the forms of the milestone alert (HU-12). It does not
 * belong to an attention, so it lives next to «nueva» and can be opened from the information tab or
 * from the timeline of P-07; «Volver» goes back to wherever it was opened from.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { router } from 'expo-router';
import type { ReactElement } from 'react';

import { AlertSettingsScreen } from '../../src/features/atencion';

const goBack = (): void => {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace('/dashboard');
  }
};

export default function AlertSettingsRoute(): ReactElement {
  return <AlertSettingsScreen onBack={goBack} />;
}
