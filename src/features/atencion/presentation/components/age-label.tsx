/**
 * Age under the date of birth, calculated on the day of the visit and shown as soon as the date is
 * complete and valid. It is a polite live region so a screen reader announces it without taking the
 * focus away from the box being typed in. While the date is incomplete there is nothing to say.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import { PATIENT_TEXTS } from '../patient-texts';

export type AgeLabelProps = {
  readonly years: number | null;
};

export const AgeLabel = ({ years }: AgeLabelProps): ReactElement => (
  <Text variant="bodyLarge" style={styles.text} accessibilityLiveRegion="polite" testID="age-label">
    {years === null ? '' : PATIENT_TEXTS.ageLabel(years)}
  </Text>
);

const styles = StyleSheet.create({
  text: {
    color: colors.authText,
    minHeight: 24,
  },
});
