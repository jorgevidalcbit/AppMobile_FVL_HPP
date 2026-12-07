/**
 * P-13 «Historial de mediciones» (E-09): a read-only table with every saved measurement, from the
 * most recent to the oldest (date and time, volume, TAS, TAD, FC, IC, result and stage), and the
 * list of steps and interventions with their time (empty until those stories exist). Everything is
 * read from what is saved on the phone, so it works without a network. The table scrolls sideways
 * when the text is enlarged, and each row is one element for a screen reader that says every value
 * after its header. «Volver» is always there: the stack has no native header and no swipe back, and
 * leaving the history never loses the place the person was in.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '../../../../core/theme';
import { Notice } from '../../../../shared/components/notice';
import { LargeButton } from '../../../../shared/ui/large-button';
import type { HistoryRow } from '../../../atencion';
import { cellOf, rowLabelOf } from './history-lines';
import { COLUMN_TITLES, HISTORY_COLUMNS, HISTORY_TEXTS, type HistoryColumn } from './history-texts';
import { useHistory, type HistoryServices } from './use-history';

// Ancho base de cada columna en dp; crece con el tamaño de texto del sistema (hasta el doble).
const COLUMN_WIDTH: Readonly<Record<HistoryColumn, number>> = {
  dateTime: 150,
  volume: 90,
  systolic: 64,
  diastolic: 64,
  heartRate: 64,
  shockIndex: 72,
  result: 104,
  stage: 112,
};
const MAX_WIDTH_SCALE = 2;

export type HistoryScreenProps = {
  readonly attentionId: string;
  readonly userId: string | null;
  // La pantalla vuelve a leer cuando cambia (al recuperar el foco).
  readonly refreshKey?: string;
  // «Volver»: deja el historial y vuelve a donde estaba.
  readonly onBack: () => void;
  // Solo para pruebas.
  readonly services?: HistoryServices;
  // Solo para pruebas: tamaño de texto del sistema.
  readonly fontScale?: number;
};

type TableProps = {
  readonly rows: readonly HistoryRow[];
  readonly scale: number;
};

const HistoryTable = ({ rows, scale }: TableProps): ReactElement => (
  <ScrollView horizontal testID="history-scroll">
    <View accessibilityLabel={HISTORY_TEXTS.tableLabel} testID="history-table">
      <View
        style={[styles.row, styles.headerRow]}
        accessibilityRole="header"
        testID="history-header"
      >
        {HISTORY_COLUMNS.map((column) => (
          <Text
            key={column}
            variant="labelLarge"
            style={[styles.cell, styles.headerCell, { width: COLUMN_WIDTH[column] * scale }]}
          >
            {COLUMN_TITLES[column]}
          </Text>
        ))}
      </View>
      {rows.map((row) => (
        <View
          key={row.eventId}
          style={styles.row}
          accessible
          accessibilityLabel={rowLabelOf(row)}
          testID={`history-row-${row.number.toString()}`}
        >
          {HISTORY_COLUMNS.map((column) => (
            <Text
              key={column}
              variant="bodyMedium"
              style={[styles.cell, { width: COLUMN_WIDTH[column] * scale }]}
              testID={`history-cell-${row.number.toString()}-${column}`}
            >
              {cellOf(row, column)}
            </Text>
          ))}
        </View>
      ))}
    </View>
  </ScrollView>
);

export const HistoryScreen = ({
  attentionId,
  userId,
  refreshKey,
  onBack,
  services,
  fontScale,
}: HistoryScreenProps): ReactElement => {
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const scale = Math.min(Math.max(fontScale ?? window.fontScale, 1), MAX_WIDTH_SCALE);
  const { state, reload } = useHistory({ attentionId, userId, refreshKey, services });
  const footerPadding = Math.max(insets.bottom, 16);

  const back = (
    <LargeButton
      label={HISTORY_TEXTS.back}
      onPress={onBack}
      variant="secondary"
      accessibilityHint={HISTORY_TEXTS.backHint}
      testID="history-back"
    />
  );

  if (state.status === 'loading') {
    return (
      <View style={styles.root} testID="history-screen">
        <View style={styles.content}>
          <Text variant="titleMedium" style={styles.text} testID="history-loading">
            {HISTORY_TEXTS.loading}
          </Text>
        </View>
      </View>
    );
  }

  if (state.status === 'error') {
    const message =
      state.kind === 'rules'
        ? HISTORY_TEXTS.rulesUnavailable
        : state.kind === 'not-found'
          ? HISTORY_TEXTS.notFound
          : HISTORY_TEXTS.readError;
    return (
      <View style={styles.root} testID="history-screen">
        <View style={styles.content}>
          <View testID={state.kind === 'rules' ? 'history-rules-unavailable' : 'history-error'}>
            <Notice message={message} />
          </View>
        </View>
        <View style={[styles.footer, { paddingBottom: footerPadding }]}>
          {state.kind === 'not-found' ? null : (
            <LargeButton label={HISTORY_TEXTS.retry} onPress={reload} testID="history-retry" />
          )}
          {back}
        </View>
      </View>
    );
  }

  const { rows, steps } = state.view.history;

  return (
    <View style={styles.root} testID="history-screen">
      <ScrollView contentContainerStyle={styles.content}>
        <Text variant="headlineSmall" style={styles.heading} accessibilityRole="header">
          {HISTORY_TEXTS.title}
        </Text>
        {rows.length === 0 ? (
          <Text variant="titleMedium" style={styles.text} testID="history-empty">
            {HISTORY_TEXTS.empty}
          </Text>
        ) : (
          <>
            <HistoryTable rows={rows} scale={scale} />
            <Text variant="bodySmall" style={styles.text} testID="history-stage-note">
              {HISTORY_TEXTS.stageNote}
            </Text>
          </>
        )}
        <Text variant="titleMedium" style={styles.heading} accessibilityRole="header">
          {HISTORY_TEXTS.stepsTitle}
        </Text>
        {steps.length === 0 ? (
          <Text variant="bodyMedium" style={styles.text} testID="history-steps-empty">
            {HISTORY_TEXTS.stepsEmpty}
          </Text>
        ) : (
          steps.map((step) => (
            <Text
              key={step.id}
              variant="bodyMedium"
              style={styles.text}
              testID={`history-step-${step.id}`}
            >
              {step.label}
            </Text>
          ))
        )}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: footerPadding }]}>{back}</View>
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
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 16,
    gap: 16,
  },
  heading: {
    color: colors.authAction,
    fontWeight: '700',
  },
  text: {
    color: colors.authText,
  },
  row: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: colors.authOutline,
  },
  headerRow: {
    backgroundColor: colors.surface,
  },
  cell: {
    paddingHorizontal: 8,
    paddingVertical: 12,
    color: colors.authText,
  },
  headerCell: {
    fontWeight: '700',
  },
  footer: {
    paddingHorizontal: 24,
    paddingTop: 8,
    gap: 12,
    backgroundColor: colors.authBackground,
  },
});
