/**
 * The block of consultation aids of P-06 (HU-08): one button for each aid that the level of the
 * attention offers (the wheel and the shock table in every attention; «Gases arteriales», the base
 * deficit classification, only in medium or high complexity) and the note that they only consult.
 * The aids are always there, with or without a stage (P06-S07 and P06-S08 are «siempre»).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import { LargeButton } from '../../../../shared/ui/large-button';
import type { ShockAid } from '../../../atencion';
import { AIDS_TEXTS } from './aids-content';

export type AidsListProps = {
  readonly aids: readonly ShockAid[];
  readonly onOpen: (aid: ShockAid) => void;
};

export const AidsList = ({ aids, onOpen }: AidsListProps): ReactElement | null =>
  aids.length === 0 ? null : (
    <View style={styles.block} testID="severity-aids">
      <Text variant="titleMedium" style={styles.title} accessibilityRole="header">
        {AIDS_TEXTS.blockTitle}
      </Text>
      <Text variant="bodyMedium" style={styles.note} testID="severity-aids-note">
        {AIDS_TEXTS.blockNote}
      </Text>
      {aids.map((aid) => (
        <LargeButton
          key={aid}
          label={AIDS_TEXTS.titles[aid]}
          onPress={() => onOpen(aid)}
          variant="secondary"
          accessibilityHint={`${AIDS_TEXTS.subtitles[aid]}. ${AIDS_TEXTS.openHint}`}
          testID={`severity-aid-${aid}`}
        />
      ))}
    </View>
  );

const styles = StyleSheet.create({
  block: {
    gap: 8,
  },
  title: {
    color: colors.authAction,
    fontWeight: '700',
  },
  note: {
    color: colors.authPlaceholder,
  },
});
