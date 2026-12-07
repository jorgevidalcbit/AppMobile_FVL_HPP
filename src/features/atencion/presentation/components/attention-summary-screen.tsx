/**
 * Provisional summary of an attention (CA-01.3, CA-01.4, CA-01.6): the level, which cannot be
 * changed, the basic data of the patient with the action to edit them (HU-02), and the actions of
 * the care lane for that level. It is where P-02 leads until the clinical evaluation (P-03) is
 * built; an attention without a date of birth is taken to P-02 first (R-NAV-01). The actions are
 * shown as a list, not as buttons: they are enabled when the HPP is confirmed. Since HU-04 it also
 * says the result of the diagnosis with «Ver resultado» (P-05), and a closed attention says it was
 * closed because it does not meet the definition, with nothing that changes it.
 *
 * @author Jorge Vidal Orozco
 * @version 1.3.0
 */

import { useEffect, type ReactElement } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import { LargeButton } from '../../../../shared/ui/large-button';
import { actionsForLevel } from '../../domain';
import { ATTENTION_TEXTS, LANE_ACTION_LABELS } from '../attention-texts';
import { closedLineOf, diagnosisLineOf, evaluationLinesOf } from '../evaluation-summary-lines';
import { LEVEL_LABELS } from '../header-texts';
import { birthDateText, PATIENT_TEXTS, weightText } from '../patient-texts';
import { useAttentionSummary } from '../use-attention-summary';

export type AttentionSummaryScreenProps = {
  readonly attentionId: string;
  readonly onBack: () => void;
  readonly refreshKey?: string;
  // Abre P-02 en modo edición.
  readonly onEditPatientData?: () => void;
  // Una atención abierta sin fecha de nacimiento va a P-02 antes que a nada (R-NAV-01).
  readonly onNeedsPatientData?: () => void;
  // Abre la evaluación clínica (P-03); la ruta la conoce, esta feature no.
  readonly onStartEvaluation?: () => void;
  // El usuario de la sesión: sin él no se lee el resultado del diagnóstico.
  readonly userId?: string | null;
  // Abre el resultado del diagnóstico (P-05); la ruta la conoce, esta feature no.
  readonly onViewDiagnosis?: () => void;
};

export const AttentionSummaryScreen = ({
  attentionId,
  onBack,
  refreshKey,
  onEditPatientData,
  onNeedsPatientData,
  onStartEvaluation,
  userId = null,
  onViewDiagnosis,
}: AttentionSummaryScreenProps): ReactElement => {
  const state = useAttentionSummary(attentionId, refreshKey, userId);
  const needsPatientData =
    state.status === 'ready' && !state.summary.closed && state.summary.patient.birthDate === null;

  useEffect(() => {
    if (needsPatientData) {
      onNeedsPatientData?.();
    }
  }, [needsPatientData, onNeedsPatientData]);

  if (state.status !== 'ready') {
    return (
      <View style={styles.root} testID="attention-summary-screen">
        <View style={styles.content}>
          <Text variant="titleMedium" style={styles.text} testID="attention-summary-status">
            {state.status === 'loading'
              ? ATTENTION_TEXTS.summaryLoading
              : ATTENTION_TEXTS.summaryNotFound}
          </Text>
        </View>
        <View style={styles.footer}>
          <LargeButton
            label={ATTENTION_TEXTS.summaryBack}
            onPress={onBack}
            testID="attention-summary-back"
          />
        </View>
      </View>
    );
  }

  const { summary } = state;
  const actions = summary.level === null ? [] : actionsForLevel(summary.level);
  return (
    <View style={styles.root} testID="attention-summary-screen">
      <ScrollView contentContainerStyle={styles.content}>
        <Text variant="headlineSmall" style={styles.title} accessibilityRole="header">
          {ATTENTION_TEXTS.summaryTitle}
        </Text>
        <View accessible style={styles.block} testID="attention-summary-level">
          <Text variant="labelLarge" style={styles.label}>
            {ATTENTION_TEXTS.summaryLevel}
          </Text>
          <Text variant="titleMedium" style={styles.text}>
            {summary.level === null ? '' : LEVEL_LABELS[summary.level]}
          </Text>
        </View>
        <View style={styles.block} testID="attention-summary-patient">
          <Text variant="labelLarge" style={styles.label} accessibilityRole="header">
            {PATIENT_TEXTS.summaryTitle}
          </Text>
          <Text variant="titleMedium" style={styles.text} testID="summary-birth-date">
            {`${PATIENT_TEXTS.summaryBirthDate}: ${birthDateText(summary.patient.birthDate)}`}
          </Text>
          {summary.patient.ageYears === null ? null : (
            <Text variant="titleMedium" style={styles.text} testID="summary-age">
              {PATIENT_TEXTS.ageLabel(summary.patient.ageYears)}
            </Text>
          )}
          <Text variant="titleMedium" style={styles.text} testID="summary-weight">
            {`${PATIENT_TEXTS.summaryWeight}: ${weightText(summary.patient.weightTenthsKg)}`}
          </Text>
        </View>
        <View style={styles.block} testID="attention-summary-evaluation">
          <Text variant="labelLarge" style={styles.label} accessibilityRole="header">
            {summary.evaluation === null
              ? ATTENTION_TEXTS.startEvaluation
              : ATTENTION_TEXTS.evaluationTitle}
          </Text>
          {summary.evaluation === null ? (
            <Text variant="bodyMedium" style={styles.text} testID="summary-evaluation-pending">
              {ATTENTION_TEXTS.evaluationPending}
            </Text>
          ) : (
            <>
              <Text variant="bodySmall" style={styles.label} testID="summary-evaluation-count">
                {ATTENTION_TEXTS.evaluationCount(summary.evaluation.count)}
              </Text>
              {evaluationLinesOf(summary.evaluation).map((line) => (
                <Text
                  key={line.id}
                  variant={line.id === 'at' ? 'bodySmall' : 'titleMedium'}
                  style={line.id === 'at' ? styles.label : styles.text}
                  testID={`summary-evaluation-${line.id}`}
                >
                  {line.text}
                </Text>
              ))}
            </>
          )}
        </View>
        {summary.evaluation === null || summary.diagnosis === null ? null : (
          <View style={styles.block} testID="attention-summary-diagnosis">
            <Text variant="labelLarge" style={styles.label} accessibilityRole="header">
              {ATTENTION_TEXTS.diagnosisTitle}
            </Text>
            <Text variant="titleMedium" style={styles.text} testID="summary-diagnosis">
              {diagnosisLineOf(summary.diagnosis)}
            </Text>
          </View>
        )}
        {summary.closed ? (
          <Text variant="titleMedium" style={styles.text} testID="summary-closed">
            {closedLineOf(summary.diagnosis)}
          </Text>
        ) : null}
        <View style={styles.block} testID="attention-summary-actions">
          <Text variant="labelLarge" style={styles.label} accessibilityRole="header">
            {ATTENTION_TEXTS.summaryActions}
          </Text>
          <Text variant="bodySmall" style={styles.label}>
            {ATTENTION_TEXTS.summaryActionsNote}
          </Text>
          {actions.map((action) => (
            <Text
              key={action}
              variant="titleMedium"
              style={styles.text}
              testID={`lane-action-${action}`}
            >
              {LANE_ACTION_LABELS[action]}
            </Text>
          ))}
        </View>
      </ScrollView>
      <View style={styles.footer}>
        {summary.closed || summary.evaluation !== null || onStartEvaluation === undefined ? null : (
          <LargeButton
            label={ATTENTION_TEXTS.startEvaluation}
            onPress={onStartEvaluation}
            accessibilityHint={ATTENTION_TEXTS.startEvaluationHint}
            testID="attention-summary-start-evaluation"
          />
        )}
        {summary.evaluation === null || onViewDiagnosis === undefined ? null : (
          <LargeButton
            label={ATTENTION_TEXTS.viewDiagnosis}
            onPress={onViewDiagnosis}
            accessibilityHint={ATTENTION_TEXTS.viewDiagnosisHint}
            testID="attention-summary-view-diagnosis"
          />
        )}
        {summary.closed || !summary.patient.editable || onEditPatientData === undefined ? null : (
          <LargeButton
            label={PATIENT_TEXTS.summaryEdit}
            onPress={onEditPatientData}
            accessibilityHint={PATIENT_TEXTS.summaryEditHint}
            testID="attention-summary-edit-patient"
          />
        )}
        <LargeButton
          label={ATTENTION_TEXTS.summaryBack}
          onPress={onBack}
          variant="secondary"
          testID="attention-summary-back"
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
    paddingVertical: 24,
    gap: 16,
  },
  title: {
    color: colors.authAction,
    fontWeight: '700',
  },
  block: {
    gap: 6,
  },
  label: {
    color: colors.authPlaceholder,
  },
  text: {
    color: colors.authText,
  },
  footer: {
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 16,
    gap: 12,
  },
});
