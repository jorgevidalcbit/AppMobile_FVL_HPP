/**
 * MSG-04: a value out of the expected range asks for a confirmation that does not block the
 * attention (CA-02.3, CA-02.5). One message per value, with «Confirmar» and «Corregir» as large
 * buttons; the alert is announced as soon as it appears.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { Notice } from '../../../../shared/components/notice';
import { LargeButton } from '../../../../shared/ui/large-button';
import type { RangeWarning } from '../../domain';
import { PATIENT_TEXTS, rangeWarningMessage } from '../patient-texts';

export type RangeConfirmationProps = {
  readonly warnings: readonly RangeWarning[];
  readonly disabled?: boolean;
  readonly onConfirm: () => void;
  readonly onCorrect: () => void;
};

export const RangeConfirmation = ({
  warnings,
  disabled = false,
  onConfirm,
  onCorrect,
}: RangeConfirmationProps): ReactElement | null =>
  warnings.length === 0 ? null : (
    <View style={styles.root} testID="range-confirmation">
      {warnings.map((warning) => (
        <View key={warning.field} testID={`range-warning-${warning.field}`}>
          <Notice message={rangeWarningMessage(warning)} />
        </View>
      ))}
      <LargeButton
        label={PATIENT_TEXTS.confirm}
        onPress={onConfirm}
        disabled={disabled}
        testID="range-confirm"
      />
      <LargeButton
        label={PATIENT_TEXTS.correct}
        onPress={onCorrect}
        disabled={disabled}
        variant="secondary"
        testID="range-correct"
      />
    </View>
  );

const styles = StyleSheet.create({
  root: {
    gap: 12,
  },
});
