/**
 * Badge with the visible sync state of an attention (design §3.4): the state is always told with a
 * text and an icon, never with color alone. The `error` state offers the retry as its action.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps, ReactElement } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../core/theme';
import { SYNC_STATE_TEXTS, type SyncBadgeState } from './sync-state-texts';

export { SYNC_STATE_TEXTS, type SyncBadgeState };

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

const ICONS: Readonly<Record<SyncBadgeState, IconName>> = {
  saved: 'content-save-outline',
  pending: 'clock-outline',
  synced: 'check-circle-outline',
  error: 'alert-outline',
  conflict: 'source-branch-sync',
};

const PALETTE: Readonly<Record<SyncBadgeState, { background: string; text: string }>> = {
  saved: { background: colors.statusNeutral, text: colors.statusNeutralText },
  pending: { background: colors.statusPending, text: colors.statusPendingText },
  synced: { background: colors.statusSynced, text: colors.statusSyncedText },
  error: { background: colors.statusError, text: colors.statusErrorText },
  conflict: { background: colors.statusError, text: colors.statusErrorText },
};

export type SyncStateBadgeProps = {
  readonly state: SyncBadgeState;
  // Solo el estado `error` ofrece la acción; sin ella el badge solo informa.
  readonly onRetry?: () => void;
};

const MIN_TOUCH_TARGET = 48;

export const SyncStateBadge = ({ state, onRetry }: SyncStateBadgeProps): ReactElement => {
  const palette = PALETTE[state];
  const text = SYNC_STATE_TEXTS[state];
  const content = (
    <>
      <MaterialCommunityIcons
        name={ICONS[state]}
        size={18}
        color={palette.text}
        importantForAccessibility="no"
      />
      <Text
        variant="labelLarge"
        style={[styles.text, { color: palette.text }]}
        testID="sync-state-badge-text"
      >
        {text}
      </Text>
    </>
  );
  if (state === 'error' && onRetry) {
    return (
      <Pressable
        onPress={onRetry}
        accessibilityRole="button"
        accessibilityLabel={text}
        style={[styles.badge, styles.action, { backgroundColor: palette.background }]}
        testID={`sync-state-badge-${state}`}
      >
        {content}
      </Pressable>
    );
  }
  return (
    <View
      accessible
      accessibilityLabel={text}
      style={[styles.badge, { backgroundColor: palette.background }]}
      testID={`sync-state-badge-${state}`}
    >
      {content}
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  action: {
    minHeight: MIN_TOUCH_TARGET,
  },
  text: {
    flexShrink: 1,
  },
});
