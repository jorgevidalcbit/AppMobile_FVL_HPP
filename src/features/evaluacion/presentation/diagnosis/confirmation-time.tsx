/**
 * The time of the first confirmation of the HPP as `hh:mm` (HU-04). It is a fixed time, not a
 * running clock: the stopwatch of the header is HU-12.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';

export type ConfirmationTimeProps = {
  readonly text: string;
};

export const ConfirmationTime = ({ text }: ConfirmationTimeProps): ReactElement => (
  <Text variant="bodyLarge" style={styles.text} accessible testID="diagnosis-confirmed-at">
    {text}
  </Text>
);

const styles = StyleSheet.create({
  text: {
    color: colors.authPlaceholder,
  },
});
