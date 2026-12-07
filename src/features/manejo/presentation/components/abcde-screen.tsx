/**
 * P-08 «ABCDE» (HU-14): the steps A, B and C of the stage protocol in that order, each element with its
 * «Hecho» (the hour is the device's, CA-14.2), the dose of each uterotonic (CA-14.4), the notices of the
 * rules MSG-18 and MSG-17 (the engine's text, always on screen) and «Continuar», which never waits for
 * any step (CA-14.8). The uterine massage appears only when the rules offer it (CA-14.9). With the
 * attention closed it is only read. It lives under the persistent header of the attention (stage and
 * level, CA-14.1), which already takes the top inset. Steps D and E (HU-15) and the measures without
 * control of the bleeding (HU-16) are added to this same screen later.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ReactElement } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '../../../../core/theme';
import { LargeButton } from '../../../../shared/ui/large-button';
import { StatusNotice } from '../../../../shared/ui/status-notice';
import { useAttentionReadOnly, type StepLetter } from '../../../atencion';
import { ABCDE_TEXTS, stageText, STEP_TITLES } from '../abcde-texts';
import { useAbcde, type AbcdeApi } from '../use-abcde';
import { AbcdeRow } from './abcde-row';

const LETTERS: readonly StepLetter[] = ['A', 'B', 'C'];

export type AbcdeScreenProps = {
  readonly attentionId: string;
  readonly userId: string | null;
  // «Continuar»: siempre disponible, aunque no se haya marcado nada (CA-14.8).
  readonly onContinue: () => void;
  // «Volver al manejo».
  readonly onBack: () => void;
  readonly requestSync?: () => void;
  // Solo para pruebas.
  readonly services?: AbcdeApi;
  readonly pollMs?: number;
};

export const AbcdeScreen = ({
  attentionId,
  userId,
  onContinue,
  onBack,
  requestSync,
  services,
  pollMs,
}: AbcdeScreenProps): ReactElement => {
  const insets = useSafeAreaInsets();
  const closedByHeader = useAttentionReadOnly();
  const state = useAbcde({ attentionId, userId, requestSync, services, pollMs });
  const footerPadding = Math.max(insets.bottom, 16);

  const backButton = (
    <LargeButton
      label={ABCDE_TEXTS.back}
      onPress={onBack}
      disabled={state.status === 'ready' && state.saving}
      variant="secondary"
      accessibilityHint={ABCDE_TEXTS.backHint}
      testID="abcde-back"
    />
  );

  if (state.status !== 'ready') {
    return (
      <View style={styles.root} testID="abcde-screen">
        <View style={styles.content}>
          {state.status === 'loading' ? (
            <Text variant="titleMedium" style={styles.text} testID="abcde-status">
              {ABCDE_TEXTS.loading}
            </Text>
          ) : state.kind === 'not-found' ? (
            <Text variant="titleMedium" style={styles.text} testID="abcde-status">
              {ABCDE_TEXTS.notFound}
            </Text>
          ) : (
            <View testID="abcde-error">
              <StatusNotice
                message={
                  state.kind === 'rules' ? ABCDE_TEXTS.rulesUnavailable : ABCDE_TEXTS.readError
                }
                actionLabel={ABCDE_TEXTS.retry}
                onAction={state.reload}
              />
            </View>
          )}
        </View>
        {/* Aun sin poder leer, «Continuar» no espera a nada: el ABCDE nunca bloquea (CA-14.8). */}
        <View style={[styles.footer, { paddingBottom: footerPadding }]}>
          <LargeButton
            label={ABCDE_TEXTS.continue}
            onPress={onContinue}
            accessibilityHint={ABCDE_TEXTS.continueHint}
            testID="abcde-continue"
          />
          {backButton}
        </View>
      </View>
    );
  }

  const { view } = state;
  const readOnly = closedByHeader || !view.open;
  const context = { stage: view.stage, level: view.level };
  const stage = stageText(view.stage);
  return (
    <View style={styles.root} testID="abcde-screen">
      {/* Los avisos del motor se ven siempre, fuera del área desplazable (CA-14.7). */}
      {view.notices.length === 0 && state.notice === null ? null : (
        <View style={styles.notices} testID="abcde-notices">
          {view.notices.map((notice) => (
            <View
              key={notice.id}
              style={styles.notice}
              accessible
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              testID={`abcde-notice-${notice.id}`}
            >
              <MaterialCommunityIcons
                name="information-outline"
                size={26}
                color={colors.statusPendingText}
                importantForAccessibility="no"
              />
              <Text variant="titleSmall" style={styles.noticeText}>
                {notice.text}
              </Text>
            </View>
          ))}
          {state.notice === null ? null : (
            <View testID="abcde-save-notice">
              <StatusNotice message={state.notice} compact />
            </View>
          )}
        </View>
      )}
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        testID="abcde-scroll"
      >
        <Text variant="headlineMedium" style={styles.title} accessibilityRole="header">
          {ABCDE_TEXTS.title}
        </Text>
        {stage === null ? null : (
          <Text variant="titleMedium" style={styles.text} testID="abcde-stage">
            {stage}
          </Text>
        )}
        {LETTERS.map((letter) => (
          <View key={letter} style={styles.section} testID={`abcde-step-${letter}`}>
            <Text variant="titleLarge" style={styles.sectionTitle} accessibilityRole="header">
              {STEP_TITLES[letter]}
            </Text>
            {view.items
              .filter((entry) => entry.letter === letter && entry.visible)
              .map((entry) => (
                <AbcdeRow
                  key={entry.item}
                  entry={entry}
                  context={context}
                  readOnly={readOnly}
                  saving={state.saving}
                  pendingVoid={state.pendingVoid}
                  onMark={(item, route) => {
                    void state.mark(item, route);
                  }}
                  onAskVoid={state.askVoid}
                  onCancelVoid={state.cancelVoid}
                  onConfirmVoid={() => {
                    void state.confirmVoid();
                  }}
                />
              ))}
          </View>
        ))}
        {readOnly ? (
          <Text variant="bodyMedium" style={styles.text} testID="abcde-read-only">
            {ABCDE_TEXTS.closed}
          </Text>
        ) : null}
      </ScrollView>
      {/* Fuera del área desplazable: los botones principales se ven siempre. */}
      <View style={[styles.footer, { paddingBottom: footerPadding }]}>
        <LargeButton
          label={ABCDE_TEXTS.continue}
          onPress={onContinue}
          accessibilityHint={ABCDE_TEXTS.continueHint}
          testID="abcde-continue"
        />
        {backButton}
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
  section: {
    gap: 12,
  },
  sectionTitle: {
    color: colors.authText,
    fontWeight: '700',
  },
  notices: {
    paddingHorizontal: 24,
    paddingTop: 12,
    gap: 8,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.statusPending,
  },
  noticeText: {
    flex: 1,
    color: colors.statusPendingText,
  },
  footer: {
    paddingHorizontal: 24,
    paddingTop: 8,
    gap: 12,
    backgroundColor: colors.authBackground,
  },
});
