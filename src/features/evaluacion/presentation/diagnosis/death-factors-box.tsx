/**
 * The box «Probabilidad de muerte» of P-05 (HU-09): the seven factors of the flowchart with the ones
 * the engine highlights marked as «Presente» by icon and text (never color alone) and announced as
 * «presente» to a screen reader. The factors without a field in the app are listed unmarked and say
 * so. It is read-only; the list is the same with and without network. The box is not drawn without
 * factors (a result that does not confirm the HPP).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import type { DeathFactor } from '../../../atencion';
import { deathFactorLinesOf, summaryOf, type DeathFactorLine } from './death-factors-lines';
import { DEATH_FACTORS_TEXTS } from './death-factors-texts';

export type DeathFactorsBoxProps = {
  readonly factors: readonly DeathFactor[];
};

const FactorRow = ({ line }: { readonly line: DeathFactorLine }): ReactElement => {
  const present = line.status === 'present';
  return (
    <View
      accessible
      accessibilityLabel={line.accessibilityLabel}
      style={[styles.row, present ? styles.rowPresent : null]}
      testID={`death-factor-${line.id}`}
    >
      <MaterialCommunityIcons
        name={present ? 'alert-circle' : 'circle-outline'}
        size={24}
        color={present ? colors.statusErrorText : colors.authPlaceholder}
        importantForAccessibility="no"
      />
      <View style={styles.texts}>
        <Text
          variant="bodyLarge"
          style={[styles.label, present ? styles.labelPresent : null]}
          testID={`death-factor-${line.id}-label`}
        >
          {line.label}
        </Text>
        {line.badge === null ? null : (
          <Text
            variant="labelLarge"
            style={present ? styles.badgePresent : styles.badgeNoField}
            testID={`death-factor-${line.id}-badge`}
          >
            {line.badge}
          </Text>
        )}
      </View>
    </View>
  );
};

export const DeathFactorsBox = ({ factors }: DeathFactorsBoxProps): ReactElement | null => {
  if (factors.length === 0) {
    return null;
  }
  const lines = deathFactorLinesOf(factors);
  return (
    <View style={styles.box} testID="death-factors">
      <Text variant="titleMedium" style={styles.title} accessibilityRole="header">
        {DEATH_FACTORS_TEXTS.title}
      </Text>
      <Text variant="bodyMedium" style={styles.summary} testID="death-factors-summary">
        {summaryOf(lines)}
      </Text>
      {lines.map((line) => (
        <FactorRow key={line.id} line={line} />
      ))}
      <Text variant="bodySmall" style={styles.note} testID="death-factors-note">
        {DEATH_FACTORS_TEXTS.note}
      </Text>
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
  summary: {
    color: colors.authText,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.authOutline,
    backgroundColor: colors.surface,
  },
  rowPresent: {
    borderColor: colors.statusErrorText,
    backgroundColor: colors.statusError,
  },
  texts: {
    flex: 1,
    gap: 2,
  },
  label: {
    color: colors.authText,
  },
  labelPresent: {
    color: colors.statusErrorText,
    fontWeight: '700',
  },
  badgePresent: {
    color: colors.statusErrorText,
    fontWeight: '700',
  },
  badgeNoField: {
    color: colors.authPlaceholder,
  },
  note: {
    color: colors.authPlaceholder,
  },
});
