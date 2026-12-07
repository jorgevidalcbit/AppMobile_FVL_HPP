/**
 * Date of birth of P-02 as three numeric boxes (day, month, year): no new dependency and no date
 * picker that depends on the version of the phone (D2-14). It is a group with a visible and a spoken
 * label, shows the age under the boxes while the date is typed (CA-02.7), and shows its error below
 * the group as an alert that is announced at once (MSG-02 CA-02.1, MSG-03 CA-02.2, CA-02.9).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { useEffect, useRef, type ReactElement } from 'react';
import { StyleSheet, View, type TextInputInstance } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import { Notice } from '../../../../shared/components/notice';
import { fieldErrorMessage, PATIENT_TEXTS } from '../patient-texts';
import { FIELD_MAX_LENGTHS, type FieldName, type FormFields } from '../patient-data-form';
import type { FieldError } from '../../domain';
import { AgeLabel } from './age-label';
import { PatientField } from './patient-field';

export type BirthDateFieldProps = {
  readonly fields: Pick<FormFields, 'day' | 'month' | 'year'>;
  readonly error: FieldError | undefined;
  readonly ageYears: number | null;
  readonly editable: boolean;
  readonly onChange: (name: FieldName, value: string) => void;
  // Cambia cuando hay que llevar el foco al día (error de la fecha).
  readonly focusSignal: number;
  readonly shouldFocus: boolean;
};

export const BirthDateField = ({
  fields,
  error,
  ageYears,
  editable,
  onChange,
  focusSignal,
  shouldFocus,
}: BirthDateFieldProps): ReactElement => {
  const dayRef = useRef<TextInputInstance>(null);

  useEffect(() => {
    if (focusSignal === 0 || !shouldFocus) {
      return;
    }
    try {
      dayRef.current?.focus();
    } catch {
      // Mover el foco es una ayuda: si la plataforma no puede, el mensaje igual se anuncia.
    }
  }, [focusSignal, shouldFocus]);

  const hasError = error !== undefined;
  return (
    <View
      style={styles.group}
      accessible={false}
      accessibilityLabel={PATIENT_TEXTS.birthDate}
      testID="birth-date-field"
    >
      <Text
        variant="titleMedium"
        style={styles.title}
        accessibilityLabel={`${PATIENT_TEXTS.birthDate}, ${PATIENT_TEXTS.birthDateRequired}`}
      >
        {PATIENT_TEXTS.birthDate}
        <Text variant="titleMedium" style={styles.required} importantForAccessibility="no">
          {' *'}
        </Text>
      </Text>
      <View style={styles.row}>
        <PatientField
          inputRef={dayRef}
          label={PATIENT_TEXTS.day}
          accessibilityLabel={PATIENT_TEXTS.dayLabel}
          placeholder={PATIENT_TEXTS.dayPlaceholder}
          value={fields.day}
          onChangeText={(value) => onChange('day', value)}
          maxLength={FIELD_MAX_LENGTHS.day}
          keyboardType="number-pad"
          hasError={hasError}
          editable={editable}
          testID="birth-day"
        />
        <PatientField
          label={PATIENT_TEXTS.month}
          accessibilityLabel={PATIENT_TEXTS.monthLabel}
          placeholder={PATIENT_TEXTS.monthPlaceholder}
          value={fields.month}
          onChangeText={(value) => onChange('month', value)}
          maxLength={FIELD_MAX_LENGTHS.month}
          keyboardType="number-pad"
          hasError={hasError}
          editable={editable}
          testID="birth-month"
        />
        <PatientField
          label={PATIENT_TEXTS.year}
          accessibilityLabel={PATIENT_TEXTS.yearLabel}
          placeholder={PATIENT_TEXTS.yearPlaceholder}
          value={fields.year}
          onChangeText={(value) => onChange('year', value)}
          maxLength={FIELD_MAX_LENGTHS.year}
          keyboardType="number-pad"
          hasError={hasError}
          editable={editable}
          testID="birth-year"
          width={110}
        />
      </View>
      <AgeLabel years={ageYears} />
      {error === undefined ? null : (
        <View testID="birth-date-error">
          <Notice message={fieldErrorMessage(error)} compact />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  group: {
    gap: 8,
  },
  title: {
    color: colors.authText,
    fontWeight: '600',
  },
  required: {
    color: colors.authError,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
});
