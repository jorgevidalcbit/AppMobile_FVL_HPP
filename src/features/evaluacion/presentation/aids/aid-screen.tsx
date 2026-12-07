/**
 * One consultation aid of P-06 (HU-08): the wheel of the shock index, the shock table or the
 * classification by base deficit («Gases arteriales»), as read-only rows of text that a screen reader
 * reads one by one and that grow with the text size. It is packaged in the app, so it is the same
 * with and without network (CA-08.5). It calculates nothing and changes nothing (CA-08.4). «Volver»
 * goes back to P-06 and nothing the person had typed is lost: the aid is its own route over the
 * screens of the attention (CA-08.3).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '../../../../core/theme';
import { LargeButton } from '../../../../shared/ui/large-button';
import type { ShockAid } from '../../../atencion';
import { AIDS_TEXTS, ROWS_OF_AID, rowLabelOf } from './aids-content';

export type AidScreenProps = {
  readonly aid: ShockAid;
  // «Volver»: cierra la ayuda y vuelve a P-06.
  readonly onBack: () => void;
};

export const AidScreen = ({ aid, onBack }: AidScreenProps): ReactElement => {
  const insets = useSafeAreaInsets();
  const rows = ROWS_OF_AID[aid];
  return (
    <View style={styles.root} testID="aid-screen">
      <ScrollView contentContainerStyle={styles.content} testID={`aid-${aid}`}>
        <Text variant="headlineSmall" style={styles.heading} accessibilityRole="header">
          {AIDS_TEXTS.titles[aid]}
        </Text>
        <Text variant="titleMedium" style={styles.text} testID="aid-subtitle">
          {AIDS_TEXTS.subtitles[aid]}
        </Text>
        {rows.map((row, index) => (
          <View
            key={row.title}
            accessible
            accessibilityLabel={rowLabelOf(row)}
            style={styles.row}
            testID={`aid-row-${(index + 1).toString()}`}
          >
            <Text variant="titleMedium" style={styles.rowTitle}>
              {row.title}
            </Text>
            {row.fields.map((item) => (
              <Text key={item.label} variant="bodyLarge" style={styles.text}>
                {`${item.label}: ${item.value}`}
              </Text>
            ))}
          </View>
        ))}
        {aid === 'shock-index-wheel' ? (
          <Text variant="bodyMedium" style={styles.note} testID="aid-wheel-note">
            {AIDS_TEXTS.wheelNote}
          </Text>
        ) : null}
        <Text variant="bodyMedium" style={styles.note} testID="aid-read-only-note">
          {AIDS_TEXTS.readOnlyNote}
        </Text>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <LargeButton
          label={AIDS_TEXTS.back}
          onPress={onBack}
          variant="secondary"
          accessibilityHint={AIDS_TEXTS.backHint}
          testID="aid-back"
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.authBackground,
  },
  content: {
    padding: 20,
    gap: 14,
  },
  heading: {
    color: colors.authAction,
    fontWeight: '700',
  },
  text: {
    color: colors.authText,
  },
  row: {
    gap: 4,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.authOutline,
    backgroundColor: colors.surface,
  },
  rowTitle: {
    color: colors.authAction,
    fontWeight: '700',
  },
  note: {
    color: colors.authPlaceholder,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 12,
    backgroundColor: colors.authBackground,
  },
});
