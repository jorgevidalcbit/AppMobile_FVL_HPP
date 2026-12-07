/**
 * Weight of P-02 in kilograms: optional, one decimal at most, with a comma or a point. The hint says
 * so and the error of the format is shown below as an alert (CA-02.4, CA-02.5).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { useEffect, useRef, type ReactElement } from 'react';
import { StyleSheet, View, type TextInputInstance } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import { Notice } from '../../../../shared/components/notice';
import type { FieldError } from '../../domain';
import { FIELD_MAX_LENGTHS, type FieldName } from '../patient-data-form';
import { fieldErrorMessage, PATIENT_TEXTS } from '../patient-texts';
import { PatientField } from './patient-field';

export type WeightFieldProps = {
  readonly value: string;
  readonly error: FieldError | undefined;
  readonly editable: boolean;
  readonly onChange: (name: FieldName, value: string) => void;
  readonly onSubmit: () => void;
  readonly focusSignal: number;
  readonly shouldFocus: boolean;
};

export const WeightField = ({
  value,
  error,
  editable,
  onChange,
  onSubmit,
  focusSignal,
  shouldFocus,
}: WeightFieldProps): ReactElement => {
  const inputRef = useRef<TextInputInstance>(null);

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

  return (
    <View style={styles.group} testID="weight-field">
      <PatientField
        inputRef={inputRef}
        label={PATIENT_TEXTS.weight}
        accessibilityLabel={PATIENT_TEXTS.weightLabel}
        placeholder="0,0"
        value={value}
        onChangeText={(next) => onChange('weight', next)}
        maxLength={FIELD_MAX_LENGTHS.weight}
        keyboardType="decimal-pad"
        hasError={error !== undefined}
        editable={editable}
        onSubmitEditing={onSubmit}
        testID="patient-weight"
        width={160}
      />
      <Text variant="bodySmall" style={styles.hint}>
        {PATIENT_TEXTS.weightHint}
      </Text>
      {error === undefined ? null : (
        <View testID="weight-error">
          <Notice message={fieldErrorMessage(error)} compact />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  group: {
    gap: 6,
  },
  hint: {
    color: colors.authPlaceholder,
  },
});
