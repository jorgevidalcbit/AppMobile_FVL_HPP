/**
 * Numeric text box of P-02 (a part of the date, or the weight): a visible label and a spoken name,
 * a number keyboard, a touch target of at least 48 dp and the same look as the other forms. The
 * error of the group is shown by the field that owns it, not here.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement, RefObject } from 'react';
import { StyleSheet, View, type TextInputInstance } from 'react-native';
import { Text, TextInput } from 'react-native-paper';

import { colors } from '../../../../core/theme';

export type PatientFieldProps = {
  readonly label: string;
  // Nombre que lee el lector de pantalla: más claro que la etiqueta corta («Día de nacimiento»).
  readonly accessibilityLabel: string;
  readonly value: string;
  readonly onChangeText: (value: string) => void;
  readonly placeholder?: string;
  readonly maxLength: number;
  readonly keyboardType: 'number-pad' | 'decimal-pad';
  readonly hasError?: boolean;
  readonly editable?: boolean;
  readonly onSubmitEditing?: () => void;
  readonly testID?: string;
  readonly width?: number;
  // Para llevar el foco al campo cuando hay un error que corregir.
  readonly inputRef?: RefObject<TextInputInstance | null>;
};

export const PATIENT_FIELD_MIN_HEIGHT = 56;

export const PatientField = ({
  label,
  accessibilityLabel,
  value,
  onChangeText,
  placeholder,
  maxLength,
  keyboardType,
  hasError = false,
  editable = true,
  onSubmitEditing,
  testID,
  width,
  inputRef,
}: PatientFieldProps): ReactElement => (
  <View style={[styles.field, width === undefined ? styles.flexible : { width }]}>
    <Text variant="labelMedium" style={styles.label}>
      {label}
    </Text>
    <TextInput
      ref={inputRef}
      mode="outlined"
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.authPlaceholder}
      keyboardType={keyboardType}
      maxLength={maxLength}
      editable={editable}
      autoCorrect={false}
      autoComplete="off"
      importantForAutofill="no"
      returnKeyType="done"
      onSubmitEditing={onSubmitEditing}
      outlineColor={hasError ? colors.authError : colors.authPlaceholder}
      activeOutlineColor={hasError ? colors.authError : colors.authAction}
      outlineStyle={styles.outline}
      textColor={colors.authText}
      style={styles.input}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !editable }}
      testID={testID}
    />
  </View>
);

const styles = StyleSheet.create({
  field: {
    gap: 6,
  },
  flexible: {
    flex: 1,
  },
  label: {
    color: colors.authText,
    fontWeight: '600',
    letterSpacing: 0,
  },
  input: {
    minHeight: PATIENT_FIELD_MIN_HEIGHT,
    fontSize: 18,
    backgroundColor: colors.surface,
  },
  outline: {
    borderRadius: 16,
    borderWidth: 2,
  },
});
