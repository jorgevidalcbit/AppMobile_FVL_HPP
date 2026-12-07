/**
 * Exclusive options of P-03 (method, bleeding time, consciousness, skin color, capillary refill):
 * a `radiogroup` with a visible label, large options that show the choice with a border, an icon and
 * the text (never color alone) and, for the optional ones, the possibility to touch the chosen one
 * again to leave it unanswered. The error of the group is shown below it (CA-03.13).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { useEffect, useRef, type ReactElement } from 'react';
import {
  AccessibilityInfo,
  findNodeHandle,
  StyleSheet,
  View,
  type ViewInstance,
} from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import { Notice } from '../../../../shared/components/notice';
import { LevelButton } from '../../../../shared/ui/level-button';
import { EVALUATION_TEXTS } from '../evaluation-texts';

export type ChoiceOption<Value extends string> = {
  readonly value: Value;
  readonly label: string;
};

export type ChoiceGroupProps<Value extends string> = {
  readonly label: string;
  readonly options: readonly ChoiceOption<Value>[];
  readonly value: Value | null;
  readonly onChange: (value: Value) => void;
  readonly required?: boolean;
  readonly error?: string;
  // Opciones una al lado de la otra (Sí / No); por defecto una debajo de otra.
  readonly horizontal?: boolean;
  readonly focusSignal?: number;
  readonly shouldFocus?: boolean;
  readonly testID: string;
};

export const ChoiceGroup = <Value extends string>({
  label,
  options,
  value,
  onChange,
  required = false,
  error,
  horizontal = false,
  focusSignal = 0,
  shouldFocus = false,
  testID,
}: ChoiceGroupProps<Value>): ReactElement => {
  const groupRef = useRef<ViewInstance>(null);

  useEffect(() => {
    if (focusSignal === 0 || !shouldFocus) {
      return;
    }
    try {
      const target = groupRef.current;
      const handle = target === null ? undefined : findNodeHandle(target);
      if (typeof handle === 'number') {
        AccessibilityInfo.setAccessibilityFocus(handle);
      }
    } catch {
      // Mover el foco es una ayuda: si la plataforma no puede, el mensaje igual se anuncia.
    }
  }, [focusSignal, shouldFocus]);

  return (
    <View style={styles.group} testID={testID}>
      <Text variant="labelMedium" style={styles.label}>
        {`${label} · ${required ? EVALUATION_TEXTS.requiredMark : EVALUATION_TEXTS.optionalMark}`}
      </Text>
      <View
        ref={groupRef}
        accessible={false}
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
        accessibilityHint={required ? undefined : EVALUATION_TEXTS.clearChoiceHint}
        style={horizontal ? styles.row : styles.column}
      >
        {options.map((option) => (
          <View key={option.value} style={horizontal ? styles.cell : undefined}>
            <LevelButton
              value={option.value}
              label={option.label}
              selected={value === option.value}
              onSelect={onChange}
              testID={`${testID}-${option.value}`}
            />
          </View>
        ))}
      </View>
      {error === undefined ? null : (
        <View testID={`${testID}-error`}>
          <Notice message={error} compact />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  group: {
    gap: 8,
  },
  label: {
    color: colors.authText,
    fontWeight: '600',
    letterSpacing: 0,
  },
  column: {
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  cell: {
    flex: 1,
  },
});
