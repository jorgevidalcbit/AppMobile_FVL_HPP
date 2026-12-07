/**
 * Option button for the complexity level of the hospital (design §3.2). It is a `radio` of a
 * `radiogroup`: it tells its full name and whether it is checked, has a touch target of at least
 * 64 dp and shows the selection with a border, a mark icon and the text, not with color alone.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ReactElement } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../core/theme';

export const LEVEL_BUTTON_MIN_HEIGHT = 64;

export type LevelButtonProps<Value extends string> = {
  readonly value: Value;
  readonly label: string;
  readonly selected: boolean;
  readonly onSelect: (value: Value) => void;
  // Identificador para pruebas de interfaz; por defecto `level-button-{valor}`.
  readonly testID?: string;
};

export const LevelButton = <Value extends string>({
  value,
  label,
  selected,
  onSelect,
  testID = `level-button-${value}`,
}: LevelButtonProps<Value>): ReactElement => (
  <Pressable
    onPress={() => onSelect(value)}
    accessibilityRole="radio"
    accessibilityLabel={label}
    accessibilityState={{ checked: selected }}
    testID={testID}
    style={({ pressed }) => [
      styles.button,
      selected ? styles.selected : styles.idle,
      pressed && styles.pressed,
    ]}
  >
    <MaterialCommunityIcons
      name={selected ? 'check-circle' : 'circle-outline'}
      size={28}
      color={selected ? colors.authAction : colors.authPlaceholder}
      importantForAccessibility="no"
    />
    <Text variant="titleMedium" style={[styles.label, selected && styles.labelSelected]}>
      {label}
    </Text>
  </Pressable>
);

const styles = StyleSheet.create({
  button: {
    minHeight: LEVEL_BUTTON_MIN_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.surface,
  },
  idle: {
    borderWidth: 1,
    borderColor: colors.authOutline,
  },
  selected: {
    borderWidth: 3,
    borderColor: colors.authAction,
  },
  pressed: {
    opacity: 0.85,
  },
  label: {
    flex: 1,
    color: colors.authText,
  },
  labelSelected: {
    fontWeight: '700',
  },
});
