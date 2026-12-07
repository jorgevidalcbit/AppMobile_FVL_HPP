/**
 * Navigation stack of the attention flow: no native header (the app draws its
 * own persistent header P-00) and no swipe-back gesture, so a clinician in the
 * middle of an attention cannot leave it by accident.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { Stack } from 'expo-router';
import type { ReactElement } from 'react';

export const AttentionStack = (): ReactElement => (
  <Stack screenOptions={{ headerShown: false, gestureEnabled: false }} />
);
