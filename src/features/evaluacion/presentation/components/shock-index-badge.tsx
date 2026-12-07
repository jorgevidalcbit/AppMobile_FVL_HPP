/**
 * The shock index (IC) of P-03 and P-04, read-only: two decimals and a comma, or «—» while the FC
 * or the TAS is missing (or the rules are not available). It is a polite live region, so the screen
 * reader says the new value when it changes, and it reads «Índice de choque 1,10» as a whole
 * (CA-03.1, CA-03.13). The text is never color alone.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import { EVALUATION_TEXTS, shockIndexReading } from '../evaluation-texts';

export type ShockIndexBadgeProps = {
  // Ya formateado («1,10»); null cuando no se puede calcular.
  readonly text: string | null;
  readonly testID?: string;
};

export const ShockIndexBadge = ({
  text,
  testID = 'shock-index',
}: ShockIndexBadgeProps): ReactElement => (
  <View
    accessible
    accessibilityRole="text"
    accessibilityLabel={shockIndexReading(text)}
    accessibilityLiveRegion="polite"
    style={styles.badge}
    testID={testID}
  >
    <View style={styles.texts}>
      <Text variant="labelLarge" style={styles.label}>
        {EVALUATION_TEXTS.shockIndex}
      </Text>
      <Text variant="bodySmall" style={styles.hint}>
        {EVALUATION_TEXTS.shockIndexHint}
      </Text>
    </View>
    <Text variant="headlineMedium" style={styles.value} testID={`${testID}-value`}>
      {text ?? EVALUATION_TEXTS.shockIndexEmpty}
    </Text>
  </View>
);

const styles = StyleSheet.create({
  badge: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.authAction,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.surface,
  },
  texts: {
    flex: 1,
    gap: 2,
  },
  label: {
    color: colors.authText,
    fontWeight: '700',
  },
  hint: {
    color: colors.authPlaceholder,
  },
  value: {
    color: colors.authAction,
    fontWeight: '700',
  },
});
