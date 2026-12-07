/**
 * P-05 «Resultado del diagnóstico» (HU-04): the result the rules engine gives for the saved
 * measurements, as a banner with its criterion and time. With the HPP confirmed (A) it offers «Ver
 * severidad»; with «No cumple» (B) it offers «Reevaluar» and «Cerrar atención» (MSG-31 first); with
 * no result it offers the clinical evaluation; a closed attention shows the result and offers
 * nothing that changes it. The result is read, never decided here; the notices are the engine's.
 * «Volver al resumen» is always there: the stack has no native header and no swipe back, so P-05
 * brings its own way back to the summary of the attention. With the HPP confirmed it also shows the
 * box «Probabilidad de muerte» (HU-09), the same with and without network. Since HU-13 the contact
 * notice of the Hospital Padrino (MSG-34) is the contact panel of the attention feature: it shows the
 * engine's notice with «Hecho» and the hour of the contact.
 *
 * @author Jorge Vidal Orozco
 * @version 1.3.0
 */

import { useMemo, useState, type ReactElement } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '../../../../core/theme';
import { Notice } from '../../../../shared/components/notice';
import { LargeButton } from '../../../../shared/ui/large-button';
import { StatusNotice } from '../../../../shared/ui/status-notice';
import {
  ContactPanel,
  getEvaluationServices,
  type ContactServices,
  type Diagnosis,
} from '../../../atencion';
import { CloseConfirmation } from './close-confirmation';
import { ConfirmationTime } from './confirmation-time';
import { CriterionLabel } from './criterion-label';
import { actionsOf, confirmedAtTextOf, criterionTextOf, titleOf } from './diagnosis-lines';
import { DeathFactorsBox } from './death-factors-box';
import { DIAGNOSIS_TEXTS } from './diagnosis-texts';
import { ResultBanner } from './result-banner';
import { useCloseAttention, type CloseAttentionServices } from './use-close-attention';
import { useDiagnosis, type DiagnosisServices } from './use-diagnosis';

export type DiagnosisScreenProps = {
  readonly attentionId: string;
  readonly userId: string | null;
  // La pantalla vuelve a leer cuando cambia (al recuperar el foco).
  readonly refreshKey?: string;
  // «Ver severidad»: abre la determinación de la severidad (HU-07).
  readonly onViewSeverity: () => void;
  // «Reevaluar» y «Evaluación clínica»: abren P-03 con un borrador vacío.
  readonly onEvaluate: () => void;
  // «Volver al resumen»: deja el resultado y vuelve al resumen de la atención.
  readonly onBack: () => void;
  // La atención quedó cerrada: se vuelve al inicio.
  readonly onClosed: () => void;
  readonly requestSync?: () => void;
  // Solo para pruebas.
  readonly services?: DiagnosisServices & CloseAttentionServices & ContactServices;
};

const noticeText = (diagnosis: Diagnosis, id: Diagnosis['notices'][number]['id']): string | null =>
  diagnosis.notices.find((notice) => notice.id === id)?.text ?? null;

export const DiagnosisScreen = ({
  attentionId,
  userId,
  refreshKey,
  onViewSeverity,
  onEvaluate,
  onBack,
  onClosed,
  requestSync,
  services,
}: DiagnosisScreenProps): ReactElement => {
  const insets = useSafeAreaInsets();
  const { state, reload } = useDiagnosis({ attentionId, userId, refreshKey, services });
  const close = useCloseAttention({ attentionId, userId, onClosed, requestSync, services });
  const contactServices = useMemo<ContactServices>(
    () => services ?? getEvaluationServices(),
    [services],
  );
  const [asking, setAsking] = useState(false);
  const [seenError, setSeenError] = useState(close.error);
  const footerPadding = Math.max(insets.bottom, 16);

  // Si el cierre falló o no se permitió, el diálogo se va y el aviso queda a la vista.
  if (seenError !== close.error) {
    setSeenError(close.error);
    if (close.error !== null) {
      setAsking(false);
    }
  }

  if (state.status === 'loading') {
    return (
      <View style={styles.root} testID="diagnosis-screen">
        <View style={styles.content}>
          <Text variant="titleMedium" style={styles.text} testID="diagnosis-loading">
            {DIAGNOSIS_TEXTS.loading}
          </Text>
        </View>
      </View>
    );
  }

  if (state.status === 'error') {
    const message =
      state.kind === 'rules'
        ? DIAGNOSIS_TEXTS.rulesUnavailable
        : state.kind === 'not-found'
          ? DIAGNOSIS_TEXTS.notFound
          : DIAGNOSIS_TEXTS.readError;
    return (
      <View style={styles.root} testID="diagnosis-screen">
        <View style={styles.content}>
          <View testID={state.kind === 'rules' ? 'diagnosis-rules-unavailable' : 'diagnosis-error'}>
            <Notice message={message} />
          </View>
        </View>
        <View style={[styles.footer, { paddingBottom: footerPadding }]}>
          {state.kind === 'not-found' ? null : (
            <LargeButton label={DIAGNOSIS_TEXTS.retry} onPress={reload} testID="diagnosis-retry" />
          )}
          <LargeButton
            label={DIAGNOSIS_TEXTS.backToSummary}
            onPress={onBack}
            variant="secondary"
            testID="diagnosis-back"
          />
        </View>
      </View>
    );
  }

  const { view } = state;
  const { diagnosis } = view;
  const actions = actionsOf(view);
  const confirmed = diagnosis?.result === 'CONFIRMED';
  const criterion = diagnosis === null ? null : criterionTextOf(diagnosis);
  const confirmedAt = diagnosis === null ? null : confirmedAtTextOf(diagnosis);

  return (
    <View style={styles.root} testID="diagnosis-screen">
      <ScrollView contentContainerStyle={styles.content}>
        <Text variant="headlineSmall" style={styles.heading} accessibilityRole="header">
          {DIAGNOSIS_TEXTS.title}
        </Text>
        {diagnosis === null ? (
          <Text variant="titleMedium" style={styles.text} testID="diagnosis-undetermined">
            {DIAGNOSIS_TEXTS.undetermined}
          </Text>
        ) : (
          <>
            <ResultBanner
              result={diagnosis.result}
              title={titleOf(diagnosis)}
              message={noticeText(diagnosis, confirmed ? 'MSG-08' : 'MSG-09')}
            />
            {criterion === null ? null : <CriterionLabel text={criterion} />}
            {confirmed && userId !== null ? (
              <ContactPanel
                attentionId={attentionId}
                userId={userId}
                screen="P-05"
                services={contactServices}
                requestSync={requestSync}
                refreshKey={refreshKey}
                testID="diagnosis-contact-notice"
              />
            ) : null}
            {confirmedAt === null ? null : <ConfirmationTime text={confirmedAt} />}
            {confirmed ? <DeathFactorsBox factors={diagnosis.deathFactors} /> : null}
          </>
        )}
        {view.open ? null : (
          <Text variant="bodyMedium" style={styles.note} testID="diagnosis-closed-note">
            {DIAGNOSIS_TEXTS.closedNote}
          </Text>
        )}
        {close.error === null ? null : (
          <View testID="diagnosis-close-error">
            <StatusNotice
              message={close.error}
              dismissLabel={DIAGNOSIS_TEXTS.cancel}
              onDismiss={close.clearError}
            />
          </View>
        )}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: footerPadding }]}>
        {actions.viewSeverity ? (
          <LargeButton
            label={DIAGNOSIS_TEXTS.viewSeverity}
            onPress={onViewSeverity}
            accessibilityHint={DIAGNOSIS_TEXTS.viewSeverityHint}
            testID="diagnosis-view-severity"
          />
        ) : null}
        {actions.reevaluate ? (
          <LargeButton
            label={DIAGNOSIS_TEXTS.reevaluate}
            onPress={onEvaluate}
            accessibilityHint={DIAGNOSIS_TEXTS.reevaluateHint}
            testID="diagnosis-reevaluate"
          />
        ) : null}
        {actions.evaluate ? (
          <LargeButton
            label={DIAGNOSIS_TEXTS.evaluate}
            onPress={onEvaluate}
            testID="diagnosis-evaluate"
          />
        ) : null}
        {actions.close ? (
          <LargeButton
            label={DIAGNOSIS_TEXTS.closeAttention}
            onPress={() => {
              setAsking(true);
            }}
            variant="secondary"
            accessibilityHint={DIAGNOSIS_TEXTS.closeAttentionHint}
            testID="diagnosis-close"
          />
        ) : null}
        <LargeButton
          label={DIAGNOSIS_TEXTS.backToSummary}
          onPress={onBack}
          variant="secondary"
          disabled={close.closing}
          accessibilityHint={DIAGNOSIS_TEXTS.backToSummaryHint}
          testID="diagnosis-back"
        />
      </View>
      <CloseConfirmation
        visible={asking}
        closing={close.closing}
        onConfirm={() => {
          void close.confirmClose();
        }}
        onCancel={() => {
          setAsking(false);
        }}
      />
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
  heading: {
    color: colors.authAction,
    fontWeight: '700',
  },
  text: {
    color: colors.authText,
  },
  note: {
    color: colors.authPlaceholder,
  },
  footer: {
    paddingHorizontal: 24,
    paddingTop: 8,
    gap: 12,
    backgroundColor: colors.authBackground,
  },
});
