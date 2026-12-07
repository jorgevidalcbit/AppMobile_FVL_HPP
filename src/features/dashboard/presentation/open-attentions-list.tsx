/**
 * List of the open attentions of the user on the home screen (FI-4). When there is none, nothing is
 * drawn: the home screen shows only its main button. The list reads from SQLite and never blocks
 * the screen while it loads.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { router } from 'expo-router';
import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../core/theme';
import { useOpenAttentions } from '../../atencion';
import { useAuthStore } from '../../authentication';
import { useOutboxStatus } from '../../offline';
import { HOME_TEXTS } from './home-texts';
import { OpenAttentionCard } from './open-attention-card';

const continueAttention = (attentionId: string): void => router.push(`/atencion/${attentionId}`);

export type OpenAttentionsListProps = {
  // Pide una pasada de sincronización; lo da el inicio.
  readonly onSyncNow?: () => void;
};

export const OpenAttentionsList = ({ onSyncNow }: OpenAttentionsListProps): ReactElement | null => {
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const outbox = useOutboxStatus();
  const refreshKey = `${outbox.pending}-${outbox.sending}-${outbox.failed}-${outbox.conflict}`;
  const { attentions } = useOpenAttentions(userId, refreshKey);
  if (attentions.length === 0) {
    return null;
  }
  return (
    <View style={styles.list} testID="home-open-attentions">
      <Text variant="titleMedium" style={styles.title} accessibilityRole="header">
        {HOME_TEXTS.openAttentions}
      </Text>
      {attentions.map((attention) => (
        <OpenAttentionCard
          key={attention.attentionId}
          attention={attention}
          onContinue={continueAttention}
          onSyncNow={onSyncNow}
        />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  list: {
    gap: 12,
  },
  title: {
    color: colors.authText,
    fontWeight: '700',
  },
});
