/**
 * Provisional screen of «Continuar» of P-08 (HU-14): the control of the bleeding and the referral
 * (P-12) are HU-18 and replace this screen. It only says so and goes back to the ABCDE.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '../../../../core/theme';
import { LargeButton } from '../../../../shared/ui/large-button';
import { ABCDE_TEXTS } from '../abcde-texts';

export type ControlPendingScreenProps = {
  readonly onBack: () => void;
};

export const ControlPendingScreen = ({ onBack }: ControlPendingScreenProps): ReactElement => {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.root} testID="control-pending-screen">
      <View style={styles.content}>
        <Text variant="titleMedium" style={styles.text} testID="control-pending-text">
          {ABCDE_TEXTS.controlPending}
        </Text>
      </View>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <LargeButton
          label={ABCDE_TEXTS.controlBack}
          onPress={onBack}
          testID="control-pending-back"
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.authBackground,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 24,
  },
  text: {
    color: colors.authText,
  },
  footer: {
    paddingHorizontal: 24,
    paddingTop: 8,
  },
});
