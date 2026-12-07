/**
 * Small sync indicator: how many changes are waiting to reach the server, how
 * many could not be sent and how many attentions have a conflict. Shows nothing
 * when everything is synced. It offers to sync now and to retry what failed;
 * the conflict only informs.
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from 'react-native-paper';

import { Notice } from '../../../shared/components/notice';
import { getOfflineServices } from '../infrastructure/offline-services';
import {
  conflictChangesMessage,
  failedChangesMessage,
  pendingChangesMessage,
  RETRY_LABEL,
  SYNC_NOW_LABEL,
  syncingChangesMessage,
} from './offline-messages';
import { useOutboxStatus } from './use-outbox-status';

export type OutboxStatusPanelProps = {
  // Pide una pasada de sincronización (la sesión la ofrece; esta feature no depende de ella).
  readonly onSyncNow?: () => void;
};

export const OutboxStatusPanel = ({
  onSyncNow,
}: OutboxStatusPanelProps = {}): ReactElement | null => {
  const { pending, sending, failed, conflict, isSyncing } = useOutboxStatus();
  const waiting = pending + sending;
  if (waiting === 0 && failed === 0 && conflict === 0) {
    return null;
  }
  const retry = (): void => {
    // La misma llave y 0 intentos; después se pide una pasada sin esperar el intervalo mínimo.
    void getOfflineServices()
      .retryFailed()
      .then(() => onSyncNow?.())
      .catch(() => undefined);
  };
  return (
    <View style={styles.panel} testID="outbox-panel-root">
      {waiting > 0 ? (
        <Notice
          compact
          message={isSyncing ? syncingChangesMessage(waiting) : pendingChangesMessage(waiting)}
        />
      ) : null}
      {failed > 0 ? <Notice compact message={failedChangesMessage(failed)} /> : null}
      {conflict > 0 ? <Notice compact message={conflictChangesMessage(conflict)} /> : null}
      <View style={styles.actions}>
        {failed > 0 ? (
          <Button
            mode="outlined"
            compact
            style={styles.action}
            onPress={retry}
            accessibilityRole="button"
            accessibilityLabel={RETRY_LABEL}
            testID="outbox-panel-retry-button"
          >
            {RETRY_LABEL}
          </Button>
        ) : null}
        {waiting > 0 && !isSyncing && onSyncNow ? (
          <Button
            mode="text"
            compact
            style={styles.action}
            onPress={onSyncNow}
            accessibilityRole="button"
            accessibilityLabel={SYNC_NOW_LABEL}
            testID="outbox-panel-sync-button"
          >
            {SYNC_NOW_LABEL}
          </Button>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  panel: {
    gap: 8,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  action: {
    minHeight: 48,
    justifyContent: 'center',
  },
});
