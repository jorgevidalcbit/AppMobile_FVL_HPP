/**
 * Large button for the clinical flow: a touch target of at least 64 dp, a visible label and a
 * disabled state that is also told to the screen reader. The label is also its accessibility name.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../core/theme';

// Blanco táctil amplio para usar con guantes o con prisa (CA-E06.6).
export const LARGE_BUTTON_MIN_HEIGHT = 64;

export type LargeButtonProps = {
  readonly label: string;
  readonly onPress: () => void;
  readonly disabled?: boolean;
  readonly variant?: 'primary' | 'secondary';
  readonly testID?: string;
  readonly accessibilityHint?: string;
};

export const LargeButton = ({
  label,
  onPress,
  disabled = false,
  variant = 'primary',
  testID,
  accessibilityHint,
}: LargeButtonProps): ReactElement => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityLabel={label}
    accessibilityHint={accessibilityHint}
    accessibilityState={{ disabled }}
    testID={testID}
    style={({ pressed }) => [
      styles.button,
      variant === 'primary' ? styles.primary : styles.secondary,
      pressed && styles.pressed,
      disabled && styles.disabled,
    ]}
  >
    <Text
      variant="titleMedium"
      style={variant === 'primary' ? styles.primaryLabel : styles.secondaryLabel}
    >
      {label}
    </Text>
  </Pressable>
);

const styles = StyleSheet.create({
  button: {
    minHeight: LARGE_BUTTON_MIN_HEIGHT,
    borderRadius: LARGE_BUTTON_MIN_HEIGHT / 2,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: {
    backgroundColor: colors.authAction,
  },
  secondary: {
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.authAction,
  },
  pressed: {
    opacity: 0.85,
  },
  disabled: {
    opacity: 0.4,
  },
  primaryLabel: {
    color: colors.authOnAction,
    textAlign: 'center',
  },
  secondaryLabel: {
    color: colors.authAction,
    textAlign: 'center',
  },
});
