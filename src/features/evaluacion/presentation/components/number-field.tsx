/**
 * Numeric text box of P-03 (volume, TAS, TAD, FC, temperature, hemoglobin): a visible label with its
 * unit, a spoken name with the unit in full, a number keyboard, a touch target of at least 48 dp and
 * the error right below the field, announced as soon as it appears (CA-03.13). When `shouldFocus`
 * and `focusSignal` say so, the focus goes to the field (first field with an error).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { useEffect, useRef, type ReactElement } from 'react';
import { StyleSheet, View, type TextInputInstance } from 'react-native';
import { Text, TextInput } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import { Notice } from '../../../../shared/components/notice';
import { EVALUATION_TEXTS } from '../evaluation-texts';

export const NUMBER_FIELD_MIN_HEIGHT = 56;

export type NumberFieldProps = {
  readonly label: string;
  readonly unit: string;
  // Nombre que lee el lector de pantalla, con la unidad completa.
  readonly accessibilityLabel: string;
  readonly value: string;
  readonly onChangeText: (value: string) => void;
  readonly keyboardType: 'number-pad' | 'decimal-pad';
  readonly maxLength: number;
  readonly required?: boolean;
  readonly hint?: string;
  readonly error?: string;
  readonly editable?: boolean;
  readonly focusSignal?: number;
  readonly shouldFocus?: boolean;
  readonly testID: string;
};

export const NumberField = ({
  label,
  unit,
  accessibilityLabel,
  value,
  onChangeText,
  keyboardType,
  maxLength,
  required = false,
  hint,
  error,
  editable = true,
  focusSignal = 0,
  shouldFocus = false,
  testID,
}: NumberFieldProps): ReactElement => {
  const inputRef = useRef<TextInputInstance>(null);
  const hasError = error !== undefined;

  useEffect(() => {
    if (focusSignal === 0 || !shouldFocus) {
      return;
    }
    try {
      inputRef.current?.focus();
    } catch {
      // Mover el foco es una ayuda: si la plataforma no puede, el mensaje igual se anuncia.
    }
  }, [focusSignal, shouldFocus]);

  const spokenName = required
    ? `${accessibilityLabel}, ${EVALUATION_TEXTS.requiredMark}`
    : accessibilityLabel;

  return (
    <View style={styles.group} testID={`${testID}-group`}>
      <Text variant="labelMedium" style={styles.label}>
        {`${label} (${unit})${required ? ` · ${EVALUATION_TEXTS.requiredMark}` : ''}`}
      </Text>
      <TextInput
        ref={inputRef}
        mode="outlined"
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        maxLength={maxLength}
        editable={editable}
        autoCorrect={false}
        autoComplete="off"
        importantForAutofill="no"
        returnKeyType="done"
        outlineColor={hasError ? colors.authError : colors.authPlaceholder}
        activeOutlineColor={hasError ? colors.authError : colors.authAction}
        outlineStyle={styles.outline}
        textColor={colors.authText}
        style={styles.input}
        accessibilityLabel={spokenName}
        accessibilityHint={error ?? hint}
        accessibilityState={{ disabled: !editable }}
        testID={testID}
      />
      {hint === undefined || hasError ? null : (
        <Text variant="bodySmall" style={styles.hint}>
          {hint}
        </Text>
      )}
      {hasError ? (
        <View testID={`${testID}-error`}>
          <Notice message={error} compact />
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  group: {
    gap: 6,
  },
  label: {
    color: colors.authText,
    fontWeight: '600',
    letterSpacing: 0,
  },
  input: {
    minHeight: NUMBER_FIELD_MIN_HEIGHT,
    fontSize: 18,
    backgroundColor: colors.surface,
  },
  outline: {
    borderRadius: 16,
    borderWidth: 2,
  },
  hint: {
    color: colors.authPlaceholder,
  },
});
