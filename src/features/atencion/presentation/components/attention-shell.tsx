/**
 * Frame of every screen of an attention: the persistent header on top, outside the scrolling
 * area, and the screen below taking the remaining height (CA-E06.1). When the attention is closed
 * the header disappears and the screens are told that the data is read only (CA-E06.5). Under the
 * header it shows the notice of the rules of a reevaluation (MSG-11, MSG-12; HU-06), if there is one.
 * Since HU-12 it also runs the milestone alerts of the stopwatch (MSG-14) for as long as the attention
 * is open, on every screen of it, and shows them under the header. Since HU-13 it also gives its
 * meaning to «Contactar Hospital Padrino» (it dials, or says why it cannot) on every screen.
 *
 * @author Jorge Vidal Orozco
 * @version 1.3.0
 */

import { Slot } from 'expo-router';
import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '../../../../core/theme';
import type { HeaderAction, HeaderSyncState } from '../../domain';
import { AttentionReadOnlyProvider } from '../read-only-context';
import { useAttentionHeader } from '../use-attention-header';
import { useMilestoneAlerts } from '../use-milestone-alerts';
import { usePadrinoCall, type UsePadrinoCallInput } from '../use-padrino-call';
import { AttentionHeader } from './attention-header';
import { AttentionNotice } from './attention-notice';
import { MilestoneNotice } from './milestone-notice';
import { PadrinoCallNotice } from './padrino-call-notice';

export type AttentionShellProps = {
  readonly attentionId: string;
  readonly syncState: HeaderSyncState | null;
  readonly refreshKey?: string;
  readonly onAction?: (action: HeaderAction) => void;
  readonly onRetry?: () => void;
  // Solo para pruebas: el número y el marcador de «Contactar Hospital Padrino».
  readonly padrino?: UsePadrinoCallInput;
};

export const AttentionShell = ({
  attentionId,
  syncState,
  refreshKey,
  onAction,
  onRetry,
  padrino,
}: AttentionShellProps): ReactElement => {
  const insets = useSafeAreaInsets();
  const { view } = useAttentionHeader({ attentionId, syncState, refreshKey });
  const closed = view?.closed ?? false;
  const padrinoCall = usePadrinoCall(padrino);
  // «Contactar Hospital Padrino» no depende de la pantalla: lo atiende el marco, y el resto de las acciones las de la ruta.
  const handleAction = (action: HeaderAction): void => {
    if (action === 'contact-padrino') {
      void padrinoCall.call();
      return;
    }
    onAction?.(action);
  };
  const milestones = useMilestoneAlerts({
    attentionId,
    startedAt: view?.stopwatch?.startedAt ?? null,
    closed,
  });
  return (
    <AttentionReadOnlyProvider value={closed}>
      <View style={[styles.root, { paddingTop: insets.top }]} testID="attention-shell">
        {view && !closed ? (
          <AttentionHeader view={view} onAction={handleAction} onRetry={onRetry} />
        ) : null}
        {view && !closed ? <AttentionNotice attentionId={attentionId} /> : null}
        {view && !closed ? <MilestoneNotice state={milestones} /> : null}
        {view && !closed ? (
          <PadrinoCallNotice state={padrinoCall.state} onDismiss={padrinoCall.dismiss} />
        ) : null}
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
