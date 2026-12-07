/**
 * Leader of the attention on P-07: optional free text of up to 40 characters with a visible label
 * and a spoken name, a hint that says not to write data of the patient, and the error of the rule
 * shown below as an alert. The first moves the focus here when the text does not meet the rule.
 * It is a text box, not a number box, so it does not reuse the numeric field of P-02 (HU-11).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { useEffect, useRef, type ReactElement } from 'react';
import { StyleSheet, View, type TextInputInstance } from 'react-native';
import { Text, TextInput } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import { Notice } from '../../../../shared/components/notice';
import { MAX_LEADER_LENGTH, type LeaderError } from '../../../atencion';
import { LEADER_ERROR_TEXTS, MANAGEMENT_TEXTS } from '../management-texts';

export const LEADER_FIELD_MIN_HEIGHT = 56;

export type LeaderFieldProps = {
  readonly value: string;
  readonly error: LeaderError | null;
  readonly editable: boolean;
  readonly onChange: (text: string) => void;
  readonly onSubmit?: () => void;
  // Sube cada vez que hay que llevar el foco al campo.
  readonly focusSignal: number;
};

export const LeaderField = ({
  value,
  error,
  editable,
  onChange,
  onSubmit,
  focusSignal,
}: LeaderFieldProps): ReactElement => {
  const inputRef = useRef<TextInputInstance>(null);

  useEffect(() => {
    if (focusSignal === 0) {
      return;
    }
    try {
      inputRef.current?.focus();
    } catch {
      // Mover el foco es una ayuda: si la plataforma no puede, el mensaje igual se anuncia.
    }
  }, [focusSignal]);

  return (
    <View style={styles.group} testID="leader-field">
      <Text variant="labelMedium" style={styles.label}>
        {MANAGEMENT_TEXTS.leaderLabel}
      </Text>
      <TextInput
        ref={inputRef}
        mode="outlined"
        value={value}
        onChangeText={onChange}
        maxLength={MAX_LEADER_LENGTH}
        editable={editable}
        autoCapitalize="words"
        autoCorrect={false}
        autoComplete="off"
        importantForAutofill="no"
        returnKeyType="done"
        onSubmitEditing={onSubmit}
        outlineColor={error === null ? colors.authPlaceholder : colors.authError}
        activeOutlineColor={error === null ? colors.authAction : colors.authError}
        outlineStyle={styles.outline}
        textColor={colors.authText}
        style={styles.input}
        accessibilityLabel={MANAGEMENT_TEXTS.leaderAccessibilityLabel}
        accessibilityHint={MANAGEMENT_TEXTS.leaderHelp}
        accessibilityState={{ disabled: !editable }}
        testID="management-leader"
      />
      <Text variant="bodySmall" style={styles.hint} testID="leader-help">
        {MANAGEMENT_TEXTS.leaderHelp}
      </Text>
      {error === null ? null : (
        <View testID="leader-error">
          <Notice message={LEADER_ERROR_TEXTS[error]} compact />
        </View>
      )}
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
    minHeight: LEADER_FIELD_MIN_HEIGHT,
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
