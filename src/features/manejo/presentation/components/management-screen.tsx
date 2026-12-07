/**
 * P-07 «Manejo inmediato» (HU-11): the first action «Defina el Líder y establezca las posiciones», the
 * optional leader, the diagram of the positions of the level of the attention, «Hecho» (with the time
 * it was marked) and «Iniciar ABCDE». «Iniciar ABCDE» never waits for «Hecho» or for a leader. With
 * the attention closed it is only read. It lives under the persistent header of the attention, which
 * already takes the top inset. Since HU-12 it also shows «Verifique la hora, inicie el cronómetro…» and the
 * timeline of the protocol (minutes 5, 10, 15, 20 and 30) with the current minute marked. Since HU-13
 * it shows, under the title, the contact notice of the Hospital Padrino of the stage (MSG-15 and MSG-16,
 * low complexity only) with «Hecho».
 *
 * @author Jorge Vidal Orozco
 * @version 1.2.0
 */

import { useMemo, type ReactElement } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '../../../../core/theme';
import { LargeButton } from '../../../../shared/ui/large-button';
import { StatusNotice } from '../../../../shared/ui/status-notice';
import {
  ContactPanel,
  formatVisitClock,
  getManagementServices,
  MilestoneTimeline,
  type ContactServices,
  type MilestoneTimelineProps,
  useAttentionReadOnly,
  useKeyboardInset,
} from '../../../atencion';
import { doneAtText, MANAGEMENT_TEXTS, verifyTimeText } from '../management-texts';
import { useManagement, type ManagementApi } from '../use-management';
import { LeaderField } from './leader-field';
import { PositionsDiagram } from './positions-diagram';

export type ManagementScreenProps = {
  readonly attentionId: string;
  readonly userId: string | null;
  // «Iniciar ABCDE» salió bien: la ruta abre la pantalla que sigue (HU-14).
  readonly onStartAbcde: () => void;
  // «Volver al estadio».
  readonly onBack: () => void;
  // Abre los ajustes de los avisos del cronómetro (HU-12); sin él el enlace no se muestra.
  readonly onOpenAlertSettings?: () => void;
  readonly requestSync?: () => void;
  // Solo para pruebas.
  readonly services?: ManagementApi;
  readonly timelineSource?: MilestoneTimelineProps['source'];
};

export const ManagementScreen = ({
  attentionId,
  userId,
  onStartAbcde,
  onBack,
  onOpenAlertSettings,
  requestSync,
  services,
  timelineSource,
}: ManagementScreenProps): ReactElement => {
  const insets = useSafeAreaInsets();
  const keyboardInset = useKeyboardInset();
  const closedByHeader = useAttentionReadOnly();
  const state = useManagement({ attentionId, userId, onStartAbcde, requestSync, services });
  const contactServices = useMemo<ContactServices>(
    () => services ?? getManagementServices(),
    [services],
  );
  // Con el teclado abierto este cubre la zona segura: no hace falta dejarle espacio.
  const footerPadding = keyboardInset > 0 ? 16 : Math.max(insets.bottom, 16);

  const backButton = (
    <LargeButton
      label={MANAGEMENT_TEXTS.back}
      onPress={onBack}
      disabled={state.status === 'ready' && state.saving}
      variant="secondary"
      accessibilityHint={MANAGEMENT_TEXTS.backHint}
      testID="management-back"
    />
  );

  if (state.status !== 'ready') {
    return (
      <View style={styles.root} testID="management-screen">
        <View style={styles.content}>
          {state.status === 'loading' ? (
            <Text variant="titleMedium" style={styles.text} testID="management-status">
              {MANAGEMENT_TEXTS.loading}
            </Text>
          ) : state.kind === 'not-found' ? (
            <Text variant="titleMedium" style={styles.text} testID="management-status">
              {MANAGEMENT_TEXTS.notFound}
            </Text>
          ) : (
            <View testID="management-error">
              <StatusNotice
                message={MANAGEMENT_TEXTS.readError}
                actionLabel={MANAGEMENT_TEXTS.retry}
                onAction={state.reload}
              />
            </View>
          )}
        </View>
        <View style={[styles.footer, { paddingBottom: footerPadding }]}>{backButton}</View>
      </View>
    );
  }

  const readOnly = closedByHeader || !state.view.open;
  const done = state.view.doneAt;
  return (
    <KeyboardAvoidingView
      style={[styles.root, { paddingBottom: keyboardInset }]}
      // iOS: el pie sube con `keyboardInset`; Android: se ajusta el alto como en los ingresos.
      enabled={Platform.OS !== 'ios'}
      behavior="height"
      testID="management-screen"
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'on-drag' : 'interactive'}
        testID="management-scroll"
      >
        <Text variant="headlineMedium" style={styles.title} accessibilityRole="header">
          {MANAGEMENT_TEXTS.title}
        </Text>
        {userId === null ? null : (
          <ContactPanel
            attentionId={attentionId}
            userId={userId}
            screen="P-07"
            services={contactServices}
            requestSync={requestSync}
            testID="management-contact"
          />
        )}
        <Text variant="titleMedium" style={styles.firstAction} testID="management-first-action">
          {MANAGEMENT_TEXTS.firstAction}
        </Text>
        <LeaderField
          value={state.leaderText}
          error={state.leaderError}
          editable={!readOnly && !state.saving}
          onChange={state.setLeaderText}
          focusSignal={state.focusSignal}
        />
        <PositionsDiagram level={state.view.level} />
        <Text variant="titleMedium" style={styles.firstAction} testID="management-verify-time">
          {verifyTimeText(state.view.level)}
        </Text>
        <MilestoneTimeline
          attentionId={attentionId}
          onOpenSettings={onOpenAlertSettings}
          source={timelineSource}
        />
        {done === null ? null : (
          <Text variant="titleMedium" style={styles.done} testID="management-done-at">
            {doneAtText(formatVisitClock(done.occurredAt, done.offsetMin))}
          </Text>
        )}
        {readOnly ? (
          <Text variant="bodyMedium" style={styles.text} testID="management-read-only">
            {MANAGEMENT_TEXTS.closed}
          </Text>
        ) : null}
        {state.notice === null ? null : (
          <View testID="management-notice">
            <StatusNotice message={state.notice} />
          </View>
        )}
      </ScrollView>
      {/* Fuera del área desplazable: los botones principales se ven siempre. */}
      <View style={[styles.footer, { paddingBottom: footerPadding }]}>
        {readOnly ? null : (
          <>
            <LargeButton
              label={MANAGEMENT_TEXTS.done}
              onPress={() => {
                void state.markDone();
              }}
              disabled={state.saving}
              variant={done === null ? 'primary' : 'secondary'}
              accessibilityHint={MANAGEMENT_TEXTS.doneHint}
              testID="management-done"
            />
            <LargeButton
              label={MANAGEMENT_TEXTS.startAbcde}
              onPress={() => {
                void state.startAbcde();
              }}
              disabled={state.saving}
              variant={done === null ? 'secondary' : 'primary'}
              accessibilityHint={MANAGEMENT_TEXTS.startAbcdeHint}
              testID="management-start-abcde"
            />
          </>
        )}
        {backButton}
      </View>
    </KeyboardAvoidingView>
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
  firstAction: {
    color: colors.authText,
    fontWeight: '700',
  },
  text: {
    color: colors.authText,
  },
  done: {
    color: colors.authAction,
    fontWeight: '700',
  },
  footer: {
    paddingHorizontal: 24,
    paddingTop: 8,
    gap: 12,
    backgroundColor: colors.authBackground,
  },
});
