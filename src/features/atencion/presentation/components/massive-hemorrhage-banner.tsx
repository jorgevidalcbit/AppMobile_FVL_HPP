/**
 * Banner of the massive hemorrhage mark. It is announced when it appears.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import { HEADER_TEXTS } from '../header-texts';

export const MassiveHemorrhageBanner = (): ReactElement => (
  <View
    style={styles.banner}
    accessible
    accessibilityRole="alert"
    accessibilityLiveRegion="polite"
    accessibilityLabel={HEADER_TEXTS.massive}
    testID="header-massive"
  >
    <MaterialCommunityIcons
      name="water-alert-outline"
      size={20}
      color={colors.authOnAction}
      importantForAccessibility="no"
    />
    <Text variant="labelLarge" style={styles.text}>
      {HEADER_TEXTS.massive}
    </Text>
  </View>
);

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: colors.primaryDark,
  },
  text: {
    color: colors.authOnAction,
    fontWeight: '700',
  },
});
