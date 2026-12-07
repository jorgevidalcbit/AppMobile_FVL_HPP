/**
 * PIN screen shown while the app is locked; the PIN is checked on the fourth digit and the
 * link below the pad leads to the email sign in. After too many wrong PINs it shows the countdown
 * of the temporary lock: the screen reader reads the lock once, not every second, and again when
 * it ends.
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

import type { ReactElement } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import { remainingAttemptsMessage, WRONG_PIN_TITLE } from '../auth-messages';
import { PinBoxes, PinPad } from '../components/pin-pad';
import { PinMessage, PinScreenLayout } from '../components/pin-screen-layout';
import { usePinUnlock } from '../hooks/use-pin-unlock';
import { AUTH_TEXTS } from '../auth-texts';

export const PinUnlockScreen = (): ReactElement => {
  const pin = usePinUnlock();

  return (
    <PinScreenLayout title={AUTH_TEXTS.enterPin} topSpacing={56}>
      {/* El rojo se quita en cuanto se teclea el siguiente intento. */}
      <PinBoxes filled={pin.length} error={pin.isWrongPin && pin.length === 0} />
      {pin.isLocked && pin.lockMessage !== null ? (
        // El grupo se lee con la frase fija; el reloj de adentro cambia sin repetirse en el lector.
        <View
          style={styles.wrongPin}
          accessible
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          accessibilityLabel={pin.lockAnnouncement ?? pin.lockMessage}
          testID="pin-lock-notice"
        >
          <Text style={styles.wrongPinTitle} testID="pin-lock-countdown">
            {pin.lockMessage}
          </Text>
        </View>
      ) : pin.unlockedAgainMessage ? (
        <View testID="pin-lock-ended-notice">
          <PinMessage message={pin.unlockedAgainMessage} />
        </View>
      ) : pin.isWrongPin && pin.remainingAttempts !== null ? (
        <View
          style={styles.wrongPin}
          accessible
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          testID="pin-wrong-notice"
        >
          <Text style={styles.wrongPinTitle}>{WRONG_PIN_TITLE}</Text>
          <Text style={styles.wrongPinDetail}>
            {remainingAttemptsMessage(pin.remainingAttempts)}
          </Text>
        </View>
      ) : pin.message ? (
        <PinMessage message={pin.message} />
      ) : null}
      <PinPad
        onDigit={pin.pressDigit}
        onDelete={pin.deleteDigit}
        disabled={pin.isVerifying || pin.isLocked}
      />
      <Pressable
        onPress={pin.useEmail}
        disabled={pin.isVerifying}
        style={styles.linkButton}
        accessibilityRole="button"
        accessibilityLabel={AUTH_TEXTS.useEmail}
        testID="pin-unlock-email-button"
      >
        <Text style={styles.link}>{AUTH_TEXTS.useEmail}</Text>
      </Pressable>
    </PinScreenLayout>
  );
};

const styles = StyleSheet.create({
  wrongPin: {
    alignItems: 'center',
    gap: 2,
  },
  wrongPinTitle: {
    color: colors.authPinError,
    fontSize: 17,
    textAlign: 'center',
  },
  wrongPinDetail: {
    color: colors.authPinError,
    fontSize: 13,
    textAlign: 'center',
  },
  link: {
    color: colors.authAction,
    fontSize: 14,
    textDecorationLine: 'underline',
  },
  linkButton: {
    minHeight: 44,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
});
