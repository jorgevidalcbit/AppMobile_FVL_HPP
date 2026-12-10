/**
 * Provisional screen behind «Iniciar manejo inmediato» of P-06 (HU-07): the management of the stage
 * (P-07) is a later story, so it only says so and goes back to P-06. It reads and writes nothing.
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
import { SEVERITY_TEXTS } from './severity-texts';

export type ManagementPendingScreenProps = {
  // «Volver»: regresa a P-06.
  readonly onBack: () => void;
};

export const ManagementPendingScreen = ({ onBack }: ManagementPendingScreenProps): ReactElement => {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.root} testID="management-pending-screen">
      <View style={styles.content}>
        <Text
          variant="titleMedium"
          style={styles.text}
          accessibilityRole="header"
          testID="management-pending-text"
        >
          {SEVERITY_TEXTS.managementPending}
        </Text>
      </View>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <LargeButton
          label={SEVERITY_TEXTS.managementPendingBack}
          onPress={onBack}
          variant="secondary"
          accessibilityHint={SEVERITY_TEXTS.managementPendingBackHint}
          testID="management-pending-back"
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
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 24,
    gap: 16,
  },
  text: {
    color: colors.authText,
  },
  footer: {
    paddingHorizontal: 24,
    paddingTop: 8,
    gap: 12,
    backgroundColor: colors.authBackground,
  },
});
