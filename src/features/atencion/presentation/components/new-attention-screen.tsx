/**
 * P-01 «Nivel de complejidad» (HU-01): the level is the first data, with two buttons and nothing
 * preselected; the date and time of the visit are read-only; «Iniciar atención» is disabled while
 * saving and, without a level, shows MSG-01 and creates nothing. There is no field for the name,
 * document or contact of the patient (CA-01.9).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { useEffect, useState, type ReactElement } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { createClock, type Clock } from '../../../../core/runtime/clock';
import { colors } from '../../../../core/theme';
import { LargeButton } from '../../../../shared/ui/large-button';
import { StatusNotice } from '../../../../shared/ui/status-notice';
import { formatVisitDateTime } from '../../domain';
import { ATTENTION_TEXTS } from '../attention-texts';
import { useStartAttention, type StartAttentionFn } from '../use-start-attention';
import { LevelError } from './level-error';
import { LevelSelector } from './level-selector';
import { VisitDateTime } from './visit-date-time';

const CLOCK_REFRESH_MS = 15_000;
const defaultClock: Clock = createClock();

export type NewAttentionScreenProps = {
  readonly userId: string | null;
  readonly onStarted: (attentionId: string) => void;
  readonly onCancel: () => void;
  readonly requestSync?: () => void;
  // Solo para pruebas.
  readonly start?: StartAttentionFn;
  readonly clock?: Clock;
};

export const NewAttentionScreen = ({
  userId,
  onStarted,
  onCancel,
  requestSync,
  start,
  clock = defaultClock,
}: NewAttentionScreenProps): ReactElement => {
  const insets = useSafeAreaInsets();
  const state = useStartAttention({ userId, onStarted, requestSync, start });
  const [now, setNow] = useState(() => clock.now());

  // La hora se mantiene al día mientras la pantalla está abierta; la que se guarda es la del toque.
  useEffect(() => {
    const timer = setInterval(() => setNow(clock.now()), CLOCK_REFRESH_MS);
    return () => clearInterval(timer);
  }, [clock]);

  return (
    <View style={[styles.root, { paddingTop: insets.top }]} testID="new-attention-screen">
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        testID="new-attention-scroll"
      >
        <Text variant="headlineMedium" style={styles.title} accessibilityRole="header">
          {ATTENTION_TEXTS.newTitle}
        </Text>
        <Text variant="titleMedium" style={styles.question}>
          {ATTENTION_TEXTS.levelGroup}
        </Text>
        <LevelSelector
          value={state.level}
          onChange={state.selectLevel}
          focusSignal={state.levelErrorCount}
        />
        {state.showLevelError ? <LevelError /> : null}
        <VisitDateTime value={formatVisitDateTime(now, clock.offsetMinutes())} />
        {state.saveError === null ? null : (
          <StatusNotice
            message={state.saveError}
            actionLabel={ATTENTION_TEXTS.retry}
            onAction={() => {
              void state.submit();
            }}
          />
        )}
      </ScrollView>
      {/* Fuera del área desplazable: el botón principal se ve siempre. */}
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <LargeButton
          label={state.submitting ? ATTENTION_TEXTS.saving : ATTENTION_TEXTS.start}
          onPress={() => {
            void state.submit();
          }}
          disabled={state.submitting}
          testID="new-attention-submit"
        />
        <LargeButton
          label={ATTENTION_TEXTS.cancel}
          onPress={onCancel}
          disabled={state.submitting}
          variant="secondary"
          testID="new-attention-cancel"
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
    gap: 16,
  },
  title: {
    color: colors.authAction,
    fontWeight: '700',
  },
  question: {
    color: colors.authText,
  },
  footer: {
    paddingHorizontal: 24,
    paddingTop: 8,
    gap: 12,
    backgroundColor: colors.authBackground,
  },
});
