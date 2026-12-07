/**
 * The clinical findings registered in the last evaluation (P06-S04, HU-07): consciousness, skin
 * color, capillary refill and temperature, as read-only lines. They are informative: they do not
 * change the stage. Only the findings that were registered are shown, and without any the block is
 * not drawn at all.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import type { FindingLine } from './severity-lines';
import { SEVERITY_TEXTS } from './severity-texts';

export type FindingsListProps = {
  readonly lines: readonly FindingLine[];
};

export const FindingsList = ({ lines }: FindingsListProps): ReactElement | null =>
  lines.length === 0 ? null : (
    <View style={styles.block} testID="severity-findings">
      <Text variant="titleMedium" style={styles.title} accessibilityRole="header">
        {SEVERITY_TEXTS.findingsTitle}
      </Text>
      {lines.map((line) => (
        <Text
          key={line.field}
          variant="bodyLarge"
          style={styles.line}
          accessible
          testID={`severity-finding-${line.field}`}
        >
          {`${line.label}: ${line.value}`}
        </Text>
      ))}
      <Text variant="bodyMedium" style={styles.note}>
        {SEVERITY_TEXTS.findingsNote}
      </Text>
    </View>
  );

const styles = StyleSheet.create({
  block: {
    gap: 6,
  },
  title: {
    color: colors.authAction,
    fontWeight: '700',
  },
  line: {
    color: colors.authText,
  },
  note: {
    color: colors.authPlaceholder,
  },
});
