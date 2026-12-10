/**
 * Frame of every screen of an attention: the persistent header on top, outside the scrolling
 * area, and the screen below taking the remaining height (CA-E06.1). When the attention is closed
 * the header disappears and the screens are told that the data is read only (CA-E06.5). Under the
 * header it shows the notice of the rules of a reevaluation (MSG-11, MSG-12; HU-06), if there is one.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import { Slot } from 'expo-router';
import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '../../../../core/theme';
import type { HeaderAction, HeaderSyncState } from '../../domain';
import { AttentionReadOnlyProvider } from '../read-only-context';
import { useAttentionHeader } from '../use-attention-header';
import { AttentionHeader } from './attention-header';
import { AttentionNotice } from './attention-notice';

export type AttentionShellProps = {
  readonly attentionId: string;
  readonly syncState: HeaderSyncState | null;
  readonly refreshKey?: string;
  readonly onAction?: (action: HeaderAction) => void;
  readonly onRetry?: () => void;
};

export const AttentionShell = ({
  attentionId,
  syncState,
  refreshKey,
  onAction,
  onRetry,
}: AttentionShellProps): ReactElement => {
  const insets = useSafeAreaInsets();
  const { view } = useAttentionHeader({ attentionId, syncState, refreshKey });
  const closed = view?.closed ?? false;
  return (
    <AttentionReadOnlyProvider value={closed}>
      <View style={[styles.root, { paddingTop: insets.top }]} testID="attention-shell">
        {view && !closed ? (
          <AttentionHeader view={view} onAction={onAction} onRetry={onRetry} />
        ) : null}
        {view && !closed ? <AttentionNotice attentionId={attentionId} /> : null}
        <View style={styles.content}>
          <Slot />
        </View>
      </View>
    </AttentionReadOnlyProvider>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.authBackground,
  },
  content: {
    flex: 1,
  },
});
