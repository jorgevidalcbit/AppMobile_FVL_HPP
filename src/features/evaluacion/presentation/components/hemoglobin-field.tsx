/**
 * Hemoglobin of P-03 (D3-14, CA-03.7): two exclusive boxes («Menor de 10 g/dL» and «Dato no
 * disponible») and the exact value. With an exact value the boxes adjust themselves and cannot be
 * changed by hand (the state shows what is saved); without it they are the person's choice. A box
 * says if it is checked and if it is disabled to the screen reader, and shows it with an icon and
 * a border, not with color alone.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ReactElement } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import type { HemoglobinState, HemoglobinView } from '../../../atencion';
import {
  EVALUATION_TEXTS,
  FIELD_ACCESSIBILITY_LABELS,
  HEMOGLOBIN_STATE_LABELS,
} from '../evaluation-texts';
import { NumberField } from './number-field';

const BOX_MIN_HEIGHT = 56;

type BoxProps = {
  readonly label: string;
  readonly checked: boolean;
  readonly enabled: boolean;
  readonly onPress: () => void;
  readonly testID: string;
};

const HemoglobinBox = ({ label, checked, enabled, onPress, testID }: BoxProps): ReactElement => (
  <Pressable
    onPress={onPress}
    disabled={!enabled}
    accessibilityRole="checkbox"
    accessibilityLabel={label}
    accessibilityState={{ checked, disabled: !enabled }}
    testID={testID}
    style={({ pressed }) => [
      styles.box,
      checked ? styles.boxChecked : styles.boxIdle,
      !enabled && styles.boxDisabled,
      pressed && styles.pressed,
    ]}
  >
    <MaterialCommunityIcons
      name={checked ? 'checkbox-marked' : 'checkbox-blank-outline'}
      size={28}
      color={checked ? colors.authAction : colors.authPlaceholder}
      importantForAccessibility="no"
    />
    <Text variant="titleMedium" style={[styles.boxLabel, checked && styles.boxLabelChecked]}>
      {label}
    </Text>
  </Pressable>
);

export type HemoglobinFieldProps = {
  // Texto del valor exacto tal como se escribió.
  readonly value: string;
  readonly view: HemoglobinView;
  readonly error?: string;
  readonly editable?: boolean;
  readonly onChangeText: (value: string) => void;
  readonly onToggle: (state: HemoglobinState) => void;
  readonly focusSignal?: number;
  readonly shouldFocus?: boolean;
};

export const HemoglobinField = ({
  value,
  view,
  error,
  editable = true,
  onChangeText,
  onToggle,
  focusSignal,
  shouldFocus,
}: HemoglobinFieldProps): ReactElement => (
  <View style={styles.group} testID="hemoglobin-field">
    <Text variant="labelMedium" style={styles.label}>
      {`${EVALUATION_TEXTS.hemoglobinChecks} · ${EVALUATION_TEXTS.optionalMark}`}
    </Text>
    <View accessible={false} style={styles.boxes}>
      <HemoglobinBox
        label={HEMOGLOBIN_STATE_LABELS.UNDER_10}
        checked={view.under10Checked}
        enabled={editable && view.under10Enabled}
        onPress={() => onToggle('UNDER_10')}
        testID="hemoglobin-under-10"
      />
      <HemoglobinBox
        label={HEMOGLOBIN_STATE_LABELS.NOT_AVAILABLE}
        checked={view.notAvailableChecked}
        enabled={editable && view.notAvailableEnabled}
        onPress={() => onToggle('NOT_AVAILABLE')}
        testID="hemoglobin-not-available"
      />
    </View>
    <NumberField
      label={EVALUATION_TEXTS.hemoglobinExact.replace(' (g/dL)', '')}
      unit="g/dL"
      accessibilityLabel={FIELD_ACCESSIBILITY_LABELS.hemoglobinTenthsGdl}
      value={value}
      onChangeText={onChangeText}
      keyboardType="decimal-pad"
      maxLength={6}
      hint={EVALUATION_TEXTS.hemoglobinHint}
      error={error}
      editable={editable}
      focusSignal={focusSignal}
      shouldFocus={shouldFocus}
      testID="evaluation-hemoglobin"
    />
  </View>
);

const styles = StyleSheet.create({
  group: {
    gap: 8,
  },
  label: {
    color: colors.authText,
    fontWeight: '600',
    letterSpacing: 0,
  },
  boxes: {
    gap: 12,
  },
  box: {
    minHeight: BOX_MIN_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.surface,
  },
  boxIdle: {
    borderWidth: 1,
    borderColor: colors.authOutline,
  },
  boxChecked: {
    borderWidth: 3,
    borderColor: colors.authAction,
  },
  boxDisabled: {
    opacity: 0.6,
  },
  pressed: {
    opacity: 0.85,
  },
  boxLabel: {
    flex: 1,
    color: colors.authText,
  },
  boxLabelChecked: {
    fontWeight: '700',
  },
});
