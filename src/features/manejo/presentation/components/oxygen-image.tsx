/**
 * Reference picture of the oxygen of step B (CA-14.10): a mask with a reservoir bag. It is drawn with
 * an icon and its caption while the Fundación sends the final image ([REC]); the instruction itself is
 * the text above it, so the picture is not the only carrier of the information and screen readers skip it.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import { ABCDE_TEXTS } from '../abcde-texts';

export type OxygenImageProps = {
  readonly testID?: string;
};

export const OxygenImage = ({ testID }: OxygenImageProps): ReactElement => (
  <View style={styles.box} importantForAccessibility="no-hide-descendants" testID={testID}>
    <MaterialCommunityIcons name="gas-cylinder" size={40} color={colors.authAction} />
    <Text variant="bodyMedium" style={styles.caption}>
      {ABCDE_TEXTS.oxygenImage}
    </Text>
  </View>
);

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.authBackground,
    borderWidth: 1,
    borderColor: colors.authOutline,
  },
  caption: {
    flex: 1,
    color: colors.authText,
  },
});
