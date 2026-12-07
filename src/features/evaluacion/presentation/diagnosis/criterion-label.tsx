/**
 * The criterion that confirmed the HPP (P05-S02, proposed): «Criterio A…» or «Criterio B…» with the
 * abnormal signs of the measurement that confirmed it. It is read as one sentence.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';

export type CriterionLabelProps = {
  readonly text: string;
};

export const CriterionLabel = ({ text }: CriterionLabelProps): ReactElement => (
  <Text variant="titleMedium" style={styles.text} accessible testID="diagnosis-criterion">
    {text}
  </Text>
);

const styles = StyleSheet.create({
  text: {
    color: colors.authText,
  },
});
