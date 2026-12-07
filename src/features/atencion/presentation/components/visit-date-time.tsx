/**
 * Date and time of the visit on P-01: read-only and automatic (P01-S01). It is a label, not a
 * field, so there is nothing to type and the clinician cannot change it.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import { ATTENTION_TEXTS } from '../attention-texts';

export type VisitDateTimeProps = {
  // Ya formateada como `dd/mm/aaaa hh:mm`.
  readonly value: string;
};

export const VisitDateTime = ({ value }: VisitDateTimeProps): ReactElement => (
  <View
    accessible
    accessibilityLabel={ATTENTION_TEXTS.visitDateTimeLabel(value)}
    style={styles.root}
    testID="visit-date-time"
  >
    <Text variant="labelLarge" style={styles.label}>
      {ATTENTION_TEXTS.visitDateTime}
    </Text>
    <Text variant="titleMedium" style={styles.value} testID="visit-date-time-value">
      {value}
    </Text>
    <Text variant="bodySmall" style={styles.hint}>
      {ATTENTION_TEXTS.visitDateTimeHint}
    </Text>
  </View>
);

const styles = StyleSheet.create({
  root: {
    gap: 2,
    paddingVertical: 8,
  },
  label: {
    color: colors.authPlaceholder,
  },
  value: {
    color: colors.authText,
    fontWeight: '600',
  },
  hint: {
    color: colors.authPlaceholder,
  },
});
