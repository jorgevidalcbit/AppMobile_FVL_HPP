/**
 * Code of the attention (`HPP-XXXX-XXXX`): the only name the app gives an attention, since it
 * keeps no identity of the patient.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import { HEADER_TEXTS } from '../header-texts';

export const AttentionCodeLabel = ({ code }: { readonly code: string }): ReactElement => (
  <Text
    variant="labelLarge"
    style={styles.text}
    accessibilityLabel={HEADER_TEXTS.codeLabel(code)}
    testID="header-code"
  >
    {code}
  </Text>
);

const styles = StyleSheet.create({
  text: {
    color: colors.authPlaceholder,
  },
});
