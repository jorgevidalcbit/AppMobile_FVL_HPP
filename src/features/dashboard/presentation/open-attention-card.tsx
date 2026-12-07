/**
 * Card of one open attention on the home screen: its code, level, start time and sync state, and
 * a «Continuar» button that returns to it (FI-4). It shows no data of the patient: there is none.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../core/theme';
import { LargeButton } from '../../../shared/ui/large-button';
import { SyncStateBadge } from '../../../shared/ui/sync-state-badge';
import { formatVisitDateTime, LEVEL_LABELS, type OpenAttentionSummary } from '../../atencion';
import { useAuthStore } from '../../authentication';
import { getOfflineServices, useAttentionSyncState } from '../../offline';
import { HOME_TEXTS } from './home-texts';

export type OpenAttentionCardProps = {
  readonly attention: OpenAttentionSummary;
  readonly onContinue: (attentionId: string) => void;
  // Pide una pasada de sincronización; se llama después de devolver a la cola lo que falló.
  readonly onSyncNow?: () => void;
};

export const OpenAttentionCard = ({
  attention,
  onContinue,
  onSyncNow,
}: OpenAttentionCardProps): ReactElement => {
  const requiresReauth = useAuthStore((state) => state.syncStatus === 'reauth-required');
  const syncState = useAttentionSyncState(attention.attentionId, requiresReauth);
  // Reintento manual (F4): lo fallido de esta atención vuelve a la cola y se pide una pasada.
  const retry = (): void => {
    getOfflineServices()
      .retryFailed(attention.attentionId)
      .then(() => onSyncNow?.())
      .catch(() => undefined);
  };
  return (
    <View style={styles.card} testID={`home-open-attention-${attention.code}`}>
      <View
        accessible
        accessibilityLabel={`${HOME_TEXTS.attentionCode(attention.code)}. ${LEVEL_LABELS[attention.level]}. ${HOME_TEXTS.openedAt(
          formatVisitDateTime(attention.openedAt, attention.openedOffsetMin),
        )}`}
        style={styles.summary}
      >
        <Text variant="titleMedium" style={styles.code}>
          {attention.code}
        </Text>
        <Text variant="bodyMedium" style={styles.text}>
          {LEVEL_LABELS[attention.level]}
        </Text>
        <Text variant="bodySmall" style={styles.hint}>
          {HOME_TEXTS.openedAt(formatVisitDateTime(attention.openedAt, attention.openedOffsetMin))}
        </Text>
      </View>
      {syncState === null ? null : <SyncStateBadge state={syncState} onRetry={retry} />}
      <LargeButton
        label={HOME_TEXTS.continueAttention}
        onPress={() => onContinue(attention.attentionId)}
        variant="secondary"
        accessibilityHint={HOME_TEXTS.continueHint(attention.code)}
        testID={`home-continue-${attention.code}`}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    gap: 10,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.authOutline,
    backgroundColor: colors.surface,
  },
  summary: {
    gap: 2,
  },
  code: {
    color: colors.authAction,
    fontWeight: '700',
  },
  text: {
    color: colors.authText,
  },
  hint: {
    color: colors.authPlaceholder,
  },
});
