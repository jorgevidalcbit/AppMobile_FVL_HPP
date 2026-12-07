/**
 * Slots for the IC and the blood volume: each one shows only when there is a measurement, so an
 * attention without measurements has neither (CA-E06.2). The IC comes already formatted («1,10»).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import { HEADER_TEXTS } from '../header-texts';

export type MeasurementSlotsProps = {
  readonly ic: string | null;
  readonly volumeMl: number | null;
};

export const MeasurementSlots = ({ ic, volumeMl }: MeasurementSlotsProps): ReactElement | null => {
  if (ic === null && volumeMl === null) {
    return null;
  }
  return (
    <View style={styles.row} testID="header-measurements">
      {ic !== null ? (
        <View
          style={styles.slot}
          accessible
          accessibilityLabel={HEADER_TEXTS.icLabel(ic)}
          testID="header-ic"
        >
          <Text variant="labelMedium" style={styles.caption}>
            {HEADER_TEXTS.ic}
          </Text>
          <Text variant="titleMedium" style={styles.value}>
            {ic}
          </Text>
        </View>
      ) : null}
      {volumeMl !== null ? (
        <View
          style={styles.slot}
          accessible
          accessibilityLabel={HEADER_TEXTS.volumeLabel(volumeMl)}
          testID="header-volume"
        >
          <Text variant="labelMedium" style={styles.caption}>
            {HEADER_TEXTS.volume}
          </Text>
          <Text variant="titleMedium" style={styles.value}>
            {HEADER_TEXTS.volumeText(volumeMl)}
          </Text>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  slot: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  caption: {
    color: colors.authPlaceholder,
  },
  value: {
    color: colors.authText,
    fontWeight: '700',
  },
});
