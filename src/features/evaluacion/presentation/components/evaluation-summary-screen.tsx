/**
 * P-04 «Resumen antes de confirmar» (HU-03): the draft of P-03 in three read-only blocks and the
 * shock index. «Corregir datos» goes back to P-03 with everything it had (CA-03.9); «Confirmar»
 * saves ONE immutable measurement and goes on to the screen the rules decided. A failed save keeps
 * the draft and offers «Reintentar»; while it saves the buttons are disabled so a double tap saves
 * once. If the route is opened without a draft, it says so and offers to go back to P-03.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '../../../../core/theme';
import { Notice } from '../../../../shared/components/notice';
import { LargeButton } from '../../../../shared/ui/large-button';
import { StatusNotice } from '../../../../shared/ui/status-notice';
import { useAttentionReadOnly } from '../../../atencion';
import { summaryBlocksOf } from '../evaluation-summary-rows';
import { EVALUATION_TEXTS } from '../evaluation-texts';
import { useEvaluationSummary, type EvaluationSummaryServices } from '../use-evaluation-summary';
import { ShockIndexBadge } from './shock-index-badge';

export type EvaluationSummaryScreenProps = {
  readonly attentionId: string;
  readonly userId: string | null;
  // La evaluación quedó guardada; `next` es la pantalla que decidió el motor.
  readonly onConfirmed: (next: string) => void;
  // «Corregir datos»: vuelve a P-03.
  readonly onCorrect: () => void;
  readonly requestSync?: () => void;
  // Solo para pruebas.
  readonly services?: EvaluationSummaryServices;
};

export const EvaluationSummaryScreen = ({
  attentionId,
  userId,
  onConfirmed,
  onCorrect,
  requestSync,
  services,
}: EvaluationSummaryScreenProps): ReactElement => {
  const insets = useSafeAreaInsets();
  const closed = useAttentionReadOnly();
  const state = useEvaluationSummary({ attentionId, userId, onConfirmed, requestSync, services });
  const footerPadding = Math.max(insets.bottom, 16);

  if (state.status === 'empty') {
    return (
      <View style={styles.root} testID="evaluation-summary-screen">
        <View style={styles.content}>
          <Text variant="titleMedium" style={styles.text} testID="evaluation-summary-empty">
            {EVALUATION_TEXTS.emptyDraft}
          </Text>
        </View>
        <View style={[styles.footer, { paddingBottom: footerPadding }]}>
          <LargeButton
            label={EVALUATION_TEXTS.correctData}
            onPress={onCorrect}
            testID="evaluation-summary-correct"
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root} testID="evaluation-summary-screen">
      <ScrollView contentContainerStyle={styles.content} testID="evaluation-summary-scroll">
        <Text variant="headlineMedium" style={styles.title} accessibilityRole="header">
          {EVALUATION_TEXTS.summaryTitle}
        </Text>
        <Text variant="bodyMedium" style={styles.text}>
          {EVALUATION_TEXTS.summarySubtitle}
        </Text>
        {summaryBlocksOf(state.draft).map((block) => (
          <View key={block.id} style={styles.block} testID={`evaluation-summary-${block.id}`}>
            <Text variant="titleMedium" style={styles.blockTitle} accessibilityRole="header">
              {block.title}
            </Text>
            {block.rows.map((row) => (
              <View
                key={row.field}
                accessible
                accessibilityLabel={`${row.label}: ${row.value}`}
                style={styles.row}
                testID={`evaluation-summary-row-${row.field}`}
              >
                <Text variant="bodyMedium" style={styles.rowLabel}>
                  {row.label}
                </Text>
                <Text variant="titleMedium" style={styles.rowValue}>
                  {row.value}
                </Text>
              </View>
            ))}
            {block.id === 'vitals' ? <ShockIndexBadge text={state.shockIndex} /> : null}
          </View>
        ))}
        {closed ? (
          <View testID="evaluation-summary-closed">
            <Notice message={EVALUATION_TEXTS.closed} />
          </View>
        ) : null}
        {state.error === null ? null : (
          <StatusNotice
            message={state.error}
            actionLabel={EVALUATION_TEXTS.retry}
            onAction={() => {
              void state.confirm();
            }}
          />
        )}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: footerPadding }]}>
        {closed ? null : (
          <LargeButton
            label={state.saving ? EVALUATION_TEXTS.saving : EVALUATION_TEXTS.confirm}
            onPress={() => {
              void state.confirm();
            }}
            disabled={state.saving}
            testID="evaluation-summary-confirm"
          />
        )}
        <LargeButton
          label={EVALUATION_TEXTS.correctData}
          onPress={onCorrect}
          disabled={state.saving}
          variant="secondary"
          testID="evaluation-summary-correct"
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.authBackground,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 16,
    gap: 20,
  },
  title: {
    color: colors.authAction,
    fontWeight: '700',
  },
  text: {
    color: colors.authText,
  },
  block: {
    gap: 10,
  },
  blockTitle: {
    color: colors.authAction,
    fontWeight: '700',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 48,
    borderBottomWidth: 1,
    borderBottomColor: colors.authOutline,
    paddingVertical: 8,
  },
  rowLabel: {
    flex: 1,
    color: colors.authPlaceholder,
  },
  rowValue: {
    flexShrink: 1,
    color: colors.authText,
    textAlign: 'right',
  },
  footer: {
    paddingHorizontal: 24,
    paddingTop: 8,
    gap: 12,
    backgroundColor: colors.authBackground,
  },
});
