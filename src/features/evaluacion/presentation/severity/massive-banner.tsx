/**
 * The mark of massive hemorrhage on P-06 (HU-10, P06-S06): an alert banner with the title
 * «Hemorragia masiva» and the notice MSG-13 of the rules engine for the level of the attention. It is
 * drawn only when the mark is «Sí» (the app never shows «No» for a missing datum, CA-10.5). It is told
 * by icon and text, never by color alone, and announced at once as an alert (CA-10.11). In low
 * complexity the engine's text is only the mark, with no package of massive transfusion (V-13).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import type { Massive } from '../../../atencion';
import { massiveLabelOf } from './severity-lines';
import { SEVERITY_TEXTS } from './severity-texts';

export type MassiveBannerProps = {
  readonly massive: Massive;
};

export const MassiveBanner = ({ massive }: MassiveBannerProps): ReactElement | null => {
  if (!massive.marked) {
    return null;
  }
  const message = massive.notice?.text ?? null;
  return (
    <View
      accessible
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      accessibilityLabel={massiveLabelOf(massive)}
      style={styles.banner}
      testID="severity-massive"
    >
      <MaterialCommunityIcons
        name="water-alert-outline"
        size={32}
        color={colors.statusErrorText}
        importantForAccessibility="no"
      />
      <View style={styles.texts}>
        <Text variant="titleLarge" style={styles.title} testID="severity-massive-title">
          {SEVERITY_TEXTS.massiveTitle}
        </Text>
        {message === null ? null : (
          <Text variant="bodyLarge" style={styles.message} testID="severity-massive-message">
            {message}
          </Text>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    padding: 16,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.statusErrorText,
    backgroundColor: colors.statusError,
  },
  texts: {
    flex: 1,
    gap: 6,
  },
  title: {
    color: colors.statusErrorText,
    fontWeight: '700',
  },
  message: {
    color: colors.statusErrorText,
  },
});
