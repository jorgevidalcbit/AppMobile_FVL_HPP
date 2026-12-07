/**
 * Dismissible, non-blocking notice for a sync state that needs attention
 * (error or conflict). Screen readers announce it when it appears; it is not
 * repeated for the same state once dismissed, and it never covers the screen.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { useState, type ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from 'react-native-paper';

import { Notice } from '../../../shared/components/notice';
import type { SyncVisibleState } from '../domain/sync-state';
import { DISMISS_LABEL, SYNC_NOTICE_MESSAGES } from './offline-messages';
import {
  dismissNotice,
  INITIAL_NOTICE_MEMORY,
  observeState,
  shouldShowNotice,
  type SyncNoticeMemory,
} from './sync-notice-memory';

export type SyncNoticeProps = {
  readonly state: SyncVisibleState | null;
};

export const SyncNotice = ({ state }: SyncNoticeProps): ReactElement | null => {
  const [memory, setMemory] = useState<SyncNoticeMemory>(INITIAL_NOTICE_MEMORY);
  // Se actualiza al renderizar: el mismo estado no reabre el aviso, otro estado sí.
  const observed = observeState(memory, state);
  if (observed !== memory) {
    setMemory(observed);
  }
  const message = state === null ? undefined : SYNC_NOTICE_MESSAGES[state];
  if (!shouldShowNotice(observed, state) || message === undefined) {
    return null;
  }
  return (
    <View style={styles.notice} testID="sync-notice-root">
      <View testID="sync-notice-message">
        <Notice message={message} compact />
      </View>
      <Button
        mode="text"
        compact
        style={styles.action}
        onPress={() => setMemory(dismissNotice(observed))}
        accessibilityRole="button"
        accessibilityLabel={DISMISS_LABEL}
        testID="sync-notice-dismiss-button"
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
