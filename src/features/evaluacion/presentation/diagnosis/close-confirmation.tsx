/**
 * MSG-31 «¿Confirma el cierre de la atención?» with «Cerrar» and «Cancelar» (HU-04). It is a modal
 * that holds the screen reader focus while it is open; «Cerrar» is disabled while the closing is
 * saved so a double tap closes once. Closing it from the system back button is the same as
 * «Cancelar».
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import { LargeButton } from '../../../../shared/ui/large-button';
import { DIAGNOSIS_TEXTS } from './diagnosis-texts';

export type CloseConfirmationProps = {
  readonly visible: boolean;
  readonly closing: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
};

export const CloseConfirmation = ({
  visible,
  closing,
  onConfirm,
  onCancel,
}: CloseConfirmationProps): ReactElement => (
  <Modal
    visible={visible}
    transparent
    animationType="fade"
    statusBarTranslucent
    onRequestClose={closing ? undefined : onCancel}
  >
    <View style={styles.backdrop}>
      <View style={styles.dialog} accessibilityViewIsModal testID="diagnosis-close-dialog">
        <Text variant="titleLarge" style={styles.question} accessibilityRole="header">
          {DIAGNOSIS_TEXTS.confirmClose}
        </Text>
        <LargeButton
          label={closing ? DIAGNOSIS_TEXTS.closing : DIAGNOSIS_TEXTS.close}
          onPress={onConfirm}
          disabled={closing}
          testID="diagnosis-close-confirm"
        />
        <LargeButton
          label={DIAGNOSIS_TEXTS.cancel}
          onPress={onCancel}
          disabled={closing}
          variant="secondary"
          testID="diagnosis-close-cancel"
        />
      </View>
    </View>
  </Modal>
);

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  dialog: {
    gap: 14,
    padding: 20,
    borderRadius: 20,
    backgroundColor: colors.authBackground,
  },
  question: {
    color: colors.authAction,
    fontWeight: '700',
  },
});
