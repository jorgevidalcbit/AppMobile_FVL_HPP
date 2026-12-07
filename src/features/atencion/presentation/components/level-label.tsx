/**
 * Level of the hospital where the attention happens, as text (CA-E06.1).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import type { ComplexityLevel } from '../../domain';
import { LEVEL_LABELS } from '../header-texts';

export const LevelLabel = ({ level }: { readonly level: ComplexityLevel }): ReactElement => (
  <Text variant="titleSmall" style={styles.text} testID="header-level">
    {LEVEL_LABELS[level]}
  </Text>
);

const styles = StyleSheet.create({
  text: {
    flexShrink: 1,
    color: colors.authText,
    fontWeight: '700',
  },
});
