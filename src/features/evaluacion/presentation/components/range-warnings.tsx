/**
 * MSG-04: a value out of the expected range asks for a confirmation that does not block the
 * evaluation (CA-03.5, CA-03.6). One message per field, with the text the rules engine gives
 * (value, unit and range), and «Confirmar» and «Corregir» as large buttons. If the value changes
 * afterwards the confirmation no longer counts and it is asked again.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { Notice } from '../../../../shared/components/notice';
import { LargeButton } from '../../../../shared/ui/large-button';
import type { EvaluationRangeWarning } from '../../../atencion';
import { EVALUATION_TEXTS } from '../evaluation-texts';

export type RangeWarningsProps = {
  readonly warnings: readonly EvaluationRangeWarning[];
  readonly disabled?: boolean;
  readonly onConfirm: () => void;
  readonly onCorrect: () => void;
};

export const RangeWarnings = ({
  warnings,
  disabled = false,
  onConfirm,
  onCorrect,
}: RangeWarningsProps): ReactElement | null =>
  warnings.length === 0 ? null : (
    <View style={styles.root} testID="range-warnings">
      {warnings.map((warning) => (
        <View key={warning.field} testID={`range-warning-${warning.field}`}>
          <Notice message={warning.text} />
        </View>
      ))}
      <LargeButton
        label={EVALUATION_TEXTS.confirm}
        onPress={onConfirm}
        disabled={disabled}
        testID="range-confirm"
      />
      <LargeButton
        label={EVALUATION_TEXTS.correct}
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
