/**
 * The notice «Probabilidad de muerte» (HU-09, HUHPP_007): the title, the sentence «Recuerde revisar la
 * Probabilidad de muerte» and the seven factors of the flowchart as a plain list of reference. Nothing
 * is marked, calculated or given as a percentage (V-53). It is shown on P-05 when the HPP is confirmed
 * and again on P-06, so it can be read during the attention (V-54); it never blocks the flow. It is
 * the same with and without network. The box is not drawn without factors.
 *
 * @author Jorge Vidal Orozco
 * @version 2.0.0
 */

import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import type { DeathFactor } from '../../../atencion';
import { deathFactorLinesOf } from './death-factors-lines';
import { DEATH_FACTORS_TEXTS } from './death-factors-texts';

export type DeathFactorsBoxProps = {
  readonly factors: readonly DeathFactor[];
  readonly testID?: string;
};

export const DeathFactorsBox = ({
  factors,
  testID = 'death-factors',
}: DeathFactorsBoxProps): ReactElement | null => {
  if (factors.length === 0) {
    return null;
  }
  return (
    <View style={styles.box} testID={testID}>
      <Text variant="titleMedium" style={styles.title} accessibilityRole="header">
        {DEATH_FACTORS_TEXTS.title}
      </Text>
      <Text variant="bodyLarge" style={styles.reminder} testID={`${testID}-reminder`}>
        {DEATH_FACTORS_TEXTS.reminder}
      </Text>
      {deathFactorLinesOf(factors).map((line) => (
        <View key={line.id} style={styles.row} accessible testID={`death-factor-${line.id}`}>
          <MaterialCommunityIcons
            name="circle-medium"
            size={24}
            color={colors.authPlaceholder}
            importantForAccessibility="no"
          />
          <Text variant="bodyLarge" style={styles.label} testID={`death-factor-${line.id}-label`}>
            {line.label}
          </Text>
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  box: {
    gap: 8,
  },
  title: {
    color: colors.authAction,
    fontWeight: '700',
  },
  reminder: {
    color: colors.authText,
    fontWeight: '700',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.authOutline,
    backgroundColor: colors.surface,
  },
  label: {
    flex: 1,
    color: colors.authText,
  },
});
