/**
 * Notice of the rules under the header (HU-06): MSG-12 when a reevaluation calculates a lower stage
 * («La nueva medición corresponde a Estadio I; la atención se mantiene en Estadio II.») and MSG-11
 * when the stage goes up. The sentence is read to a screen reader when it appears and says the
 * stage in words, so it never depends on color alone (CA-06.10). «Cerrar» dismisses it.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import { useAttentionStore } from '../attention-store';
import { HEADER_TEXTS } from '../header-texts';

const MIN_TOUCH_TARGET = 48;

export type AttentionNoticeProps = {
  readonly attentionId: string;
};

export const AttentionNotice = ({ attentionId }: AttentionNoticeProps): ReactElement | null => {
  const notice = useAttentionStore((state) => state.notice);
  const dismiss = useAttentionStore((state) => state.dismissNotice);
  if (notice === null || notice.attentionId !== attentionId) {
    return null;
  }
  return (
    <View style={styles.banner} testID="attention-notice">
      <Text
        variant="bodyMedium"
        style={styles.text}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        testID="attention-notice-text"
      >
        {notice.text}
      </Text>
      <Button
        mode="text"
        compact
        onPress={dismiss}
        style={styles.close}
        contentStyle={styles.closeContent}
        textColor={colors.authAction}
        accessibilityRole="button"
        accessibilityLabel={HEADER_TEXTS.noticeClose}
        testID="attention-notice-close"
      >
        {HEADER_TEXTS.noticeClose}
      </Button>
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.authOutline,
  },
  text: {
    flex: 1,
  },
  close: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: 'center',
  },
  closeContent: {
    minHeight: MIN_TOUCH_TARGET,
  },
});
