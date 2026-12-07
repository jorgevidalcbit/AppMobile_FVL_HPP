/**
 * Notice of a state that deserves attention, with an optional action and an optional dismiss. It
 * reuses the shared `Notice` (alert role, announced when it appears) and never blocks the screen.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from 'react-native-paper';

import { Notice } from '../components/notice';

export type StatusNoticeProps = {
  readonly message: string;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly dismissLabel?: string;
  readonly onDismiss?: () => void;
  readonly compact?: boolean;
};

const MIN_TOUCH_TARGET = 48;

export const StatusNotice = ({
  message,
  actionLabel,
  onAction,
  dismissLabel,
  onDismiss,
  compact = false,
}: StatusNoticeProps): ReactElement => (
  <View style={styles.root} testID="status-notice">
    <Notice message={message} compact={compact} />
    {(actionLabel && onAction) || (dismissLabel && onDismiss) ? (
      <View style={styles.actions}>
        {dismissLabel && onDismiss ? (
          <Button
            mode="text"
            compact
            onPress={onDismiss}
            style={styles.action}
            accessibilityRole="button"
            accessibilityLabel={dismissLabel}
            testID="status-notice-dismiss"
          >
            {dismissLabel}
          </Button>
        ) : null}
        {actionLabel && onAction ? (
          <Button
            mode="outlined"
            compact
            onPress={onAction}
            style={styles.action}
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
            testID="status-notice-action"
          >
            {actionLabel}
          </Button>
        ) : null}
      </View>
    ) : null}
  </View>
);

const styles = StyleSheet.create({
  root: {
    gap: 4,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  action: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: 'center',
  },
});
