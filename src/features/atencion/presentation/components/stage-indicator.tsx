/**
 * Stage of the hemorrhage, told with text («Estadio II») and with a color, so it is understood
 * without seeing the color and read by the screen reader as text (CA-E06.6).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import type { HeaderStage } from '../../domain';
import { STAGE_LABELS } from '../header-texts';

const BACKGROUNDS: Readonly<Record<HeaderStage, string>> = {
  1: colors.stage1,
  2: colors.stage2,
  3: colors.stage3,
};

export const StageIndicator = ({ stage }: { readonly stage: HeaderStage }): ReactElement => (
  <View
    accessible
    accessibilityLabel={STAGE_LABELS[stage]}
    style={[styles.badge, { backgroundColor: BACKGROUNDS[stage] }]}
    testID="header-stage"
  >
    <Text variant="titleSmall" style={styles.text}>
      {STAGE_LABELS[stage]}
    </Text>
  </View>
);

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  text: {
    color: colors.stageText,
    fontWeight: '700',
  },
});
