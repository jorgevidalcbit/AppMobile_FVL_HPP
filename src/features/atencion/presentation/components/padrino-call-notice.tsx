/**
 * Notice under the header when the button «Contactar Hospital Padrino» could not dial (HU-13): either
 * there is no configured number (CA-13.3) or the device has no dialer (CA-13.4), in which case the
 * number is shown as selectable text so it can be copied. It is announced as an alert, it never
 * blocks the attention and «Cerrar» dismisses it.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import { PADRINO_CALL_TEXTS } from '../contact-texts';
import type { PadrinoCallState } from '../use-padrino-call';

const MIN_TOUCH_TARGET = 48;

export type PadrinoCallNoticeProps = {
  readonly state: PadrinoCallState;
  readonly onDismiss: () => void;
};

export const PadrinoCallNotice = ({
  state,
  onDismiss,
}: PadrinoCallNoticeProps): ReactElement | null => {
  if (state.kind === 'idle') {
    return null;
  }
  return (
    <View style={styles.banner} testID="padrino-call-notice">
      <View style={styles.body}>
        <Text
          variant="bodyMedium"
          style={styles.text}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          testID="padrino-call-notice-text"
        >
          {state.kind === 'no-number' ? PADRINO_CALL_TEXTS.noNumber : PADRINO_CALL_TEXTS.noDialer}
        </Text>
        {state.kind === 'no-dialer' ? (
          <Text
            variant="titleMedium"
            selectable
            style={styles.number}
            accessibilityLabel={PADRINO_CALL_TEXTS.numberLabel(state.display)}
            testID="padrino-call-number"
          >
            {state.display}
          </Text>
        ) : null}
      </View>
      <Button
        mode="text"
        compact
        onPress={onDismiss}
        style={styles.close}
        contentStyle={styles.closeContent}
        textColor={colors.authAction}
        accessibilityRole="button"
        accessibilityLabel={PADRINO_CALL_TEXTS.close}
        testID="padrino-call-notice-close"
      >
        {PADRINO_CALL_TEXTS.close}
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
  body: {
    flex: 1,
  },
  text: {
    color: colors.authText,
  },
  number: {
    color: colors.authAction,
    fontWeight: '700',
    marginTop: 4,
  },
  close: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: 'center',
  },
  closeContent: {
    minHeight: MIN_TOUCH_TARGET,
  },
});
