/**
 * Shows the visible sync state of an attention (saved, pending, synced, error
 * or conflict) with the actions that make sense for it: sync now when
 * something is waiting, retry when something failed. The conflict only informs
 * (it is resolved elsewhere) and never offers to overwrite anything.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps, ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';

import { colors } from '../../../core/theme';
import type { SyncVisibleState } from '../domain/sync-state';
import { getOfflineServices } from '../infrastructure/offline-services';
import { RETRY_LABEL, SYNC_NOW_LABEL, SYNC_STATE_LABELS } from './offline-messages';
import { SyncNotice } from './sync-notice';
import { useAttentionSyncState } from './use-attention-sync-state';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

const ICONS: Readonly<Record<SyncVisibleState, IconName>> = {
  saved: 'content-save-outline',
  pending: 'cloud-upload-outline',
  synced: 'cloud-check-outline',
  error: 'cloud-alert-outline',
  conflict: 'alert-circle-outline',
};

export type SyncStateIndicatorProps = {
  readonly attentionId: string;
  // La sesión pide ingresar de nuevo: lo guardado queda pendiente hasta entonces.
  readonly requiresReauth: boolean;
  // Pide una pasada de sincronización (la sesión la ofrece; esta feature no depende de ella).
  readonly onSyncNow?: () => void;
};

export const canSyncNow = (state: SyncVisibleState): boolean =>
  state === 'saved' || state === 'pending' || state === 'error';

export const SyncStateIndicator = ({
  attentionId,
  requiresReauth,
  onSyncNow,
}: SyncStateIndicatorProps): ReactElement | null => {
  const state = useAttentionSyncState(attentionId, requiresReauth);
  if (state === null) {
    return null;
  }
  const retry = (): void => {
    // La misma llave y 0 intentos; después se pide una pasada sin esperar el intervalo mínimo.
    void getOfflineServices()
      .retryFailed(attentionId)
      .then(() => onSyncNow?.())
      .catch(() => undefined);
  };
  return (
    <View style={styles.root}>
      <View
        style={styles.row}
        accessible
        accessibilityLabel={SYNC_STATE_LABELS[state]}
        testID={`sync-state-${state}`}
      >
        <MaterialCommunityIcons
          name={ICONS[state]}
          size={18}
          color={
            state === 'error' || state === 'conflict' ? colors.primaryDark : colors.authVersion
          }
          importantForAccessibility="no"
        />
        <Text variant="labelLarge" style={styles.label} testID="sync-state-label">
          {SYNC_STATE_LABELS[state]}
        </Text>
      </View>
      <SyncNotice state={state} />
      <View style={styles.actions}>
        {state === 'error' ? (
          <Button
            mode="outlined"
            compact
            style={styles.action}
            onPress={retry}
            accessibilityRole="button"
            accessibilityLabel={RETRY_LABEL}
            testID="sync-state-retry-button"
          >
            {RETRY_LABEL}
          </Button>
        ) : null}
        {canSyncNow(state) && onSyncNow ? (
          <Button
            mode="text"
            compact
            style={styles.action}
            onPress={onSyncNow}
            accessibilityRole="button"
            accessibilityLabel={SYNC_NOW_LABEL}
            testID="sync-state-sync-button"
          >
            {SYNC_NOW_LABEL}
          </Button>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    gap: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  label: {
    color: colors.text,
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
