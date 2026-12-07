/**
 * One-time notice (N-28) after the local database could not be opened and a new
 * one was created: the previous data is kept aside for support. Dismissible and
 * non-blocking; it appears once, because the flag is consumed when it is read.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { useEffect, useState, type ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from 'react-native-paper';

import { Notice } from '../../../shared/components/notice';
import { getOfflineServices } from '../infrastructure/offline-services';
import { DISMISS_LABEL, RECOVERY_NOTICE_MESSAGE } from './offline-messages';

export const RecoveryNotice = (): ReactElement | null => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const services = getOfflineServices();
    // El aviso solo existe después de abrir la base: se abre (contando) y luego se consume la marca.
    void services
      .refreshStatus()
      .catch(() => undefined)
      .then(() => {
        if (services.takeRecoveryNotice()) {
          setVisible(true);
        }
      });
  }, []);

  if (!visible) {
    return null;
  }
  return (
    <View style={styles.notice} testID="recovery-notice-root">
      <View testID="recovery-notice-message">
        <Notice message={RECOVERY_NOTICE_MESSAGE} compact />
      </View>
      <Button
        mode="text"
        compact
        style={styles.action}
        onPress={() => setVisible(false)}
        accessibilityRole="button"
        accessibilityLabel={DISMISS_LABEL}
        testID="recovery-notice-dismiss-button"
      >
        {DISMISS_LABEL}
      </Button>
    </View>
  );
};

const styles = StyleSheet.create({
  notice: {
    gap: 4,
  },
  action: {
    alignSelf: 'flex-end',
    minHeight: 48,
    justifyContent: 'center',
  },
});
