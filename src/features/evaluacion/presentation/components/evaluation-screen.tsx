/**
 * P-03 «Evaluación clínica» (HU-03): the five required data (bleeding volume, bleeding time, TAS,
 * TAD and FC) and the optional findings, in three blocks, with the shock index calculated live. It
 * decides nothing clinical: the numbers, the notices and the review come from the service of the
 * attention (the rules engine). «Revisar y confirmar» goes on to P-04 only when the review passes;
 * a missing field, a TAD not below the TAS, a value over the ceiling or a range warning waits for
 * the person here, with the message under the field and the focus on the first one. There is no
 * field for the respiratory rate (CA-03.8). It lives under the persistent header of the attention.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '../../../../core/theme';
import { Notice } from '../../../../shared/components/notice';
import { LargeButton } from '../../../../shared/ui/large-button';
import { StatusNotice } from '../../../../shared/ui/status-notice';
import {
  BLEEDING_METHODS,
  BLEEDING_TIMES,
  CAPILLARY_REFILLS,
  CONSCIOUSNESS_LEVELS,
  SKIN_COLORS,
  useAttentionReadOnly,
  useKeyboardInset,
} from '../../../atencion';
import { TEXT_MAX_LENGTH } from '../evaluation-form';
import {
  BLEEDING_TIME_LABELS,
  CAPILLARY_REFILL_LABELS,
  CONSCIOUSNESS_LABELS,
  EVALUATION_TEXTS,
  FIELD_ACCESSIBILITY_LABELS,
  FIELD_LABELS,
  FIELD_NAMES,
  METHOD_OPTION_LABELS,
  SKIN_COLOR_LABELS,
  UTERINE_TONE_NO_LABEL,
  UTERINE_TONE_YES_LABEL,
} from '../evaluation-texts';
import { useEvaluationForm, type EvaluationFormServices } from '../use-evaluation-form';
import { ChoiceGroup } from './choice-group';
import { HemoglobinField } from './hemoglobin-field';
import { NumberField } from './number-field';
import { RangeWarnings } from './range-warnings';
import { ShockIndexBadge } from './shock-index-badge';
import { ShockIndexReference } from './shock-index-reference';
import { YesNoGroup } from './yes-no-group';

export type EvaluationScreenProps = {
  readonly attentionId: string;
  readonly userId: string | null;
  // La revisión pasó: sigue P-04.
  readonly onReviewed: () => void;
  readonly onCancel: () => void;
  // Solo para pruebas.
  readonly services?: EvaluationFormServices;
};

const options = <Value extends string>(
  values: readonly Value[],
  labels: Readonly<Record<Value, string>>,
) => values.map((value) => ({ value, label: labels[value] }));

export const EvaluationScreen = ({
  attentionId,
  userId,
  onReviewed,
  onCancel,
  services,
}: EvaluationScreenProps): ReactElement => {
  const insets = useSafeAreaInsets();
  const keyboardInset = useKeyboardInset();
  const closed = useAttentionReadOnly();
  const state = useEvaluationForm({ attentionId, userId, onReviewed, services });
  const { form, errors } = state;
  const asking = state.rangeWarnings.length > 0;
  const editable = !closed && !state.reviewing;
  // Con el teclado abierto este cubre la zona segura: no hace falta dejarle espacio.
  const footerPadding = keyboardInset > 0 ? 16 : Math.max(insets.bottom, 16);
  const focus = (field: string): boolean => state.focusField === field;

  return (
    <View style={[styles.root, { paddingBottom: keyboardInset }]} testID="evaluation-screen">
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        // El teclado numérico de iOS no tiene tecla «Listo»: arrastrar el contenido lo cierra.
        keyboardDismissMode={Platform.OS === 'ios' ? 'on-drag' : 'interactive'}
        testID="evaluation-scroll"
      >
        <Text variant="headlineMedium" style={styles.title} accessibilityRole="header">
          {EVALUATION_TEXTS.title}
        </Text>

        {state.rulesUnavailable ? (
          <View testID="rules-unavailable">
            <Notice message={EVALUATION_TEXTS.rulesUnavailable} />
          </View>
        ) : null}
        {closed ? (
          <Text variant="bodyMedium" style={styles.text} testID="evaluation-read-only">
            {EVALUATION_TEXTS.closed}
          </Text>
        ) : null}

        <View style={styles.block} testID="evaluation-bleeding">
          <Text variant="titleMedium" style={styles.blockTitle} accessibilityRole="header">
            {EVALUATION_TEXTS.bleedingBlock}
          </Text>
          <NumberField
            label={FIELD_NAMES.bleedingMl}
            unit="mL"
            accessibilityLabel={FIELD_ACCESSIBILITY_LABELS.bleedingMl}
            value={form.texts.bleedingMl}
            onChangeText={(value) => state.setText('bleedingMl', value)}
            keyboardType="number-pad"
            maxLength={TEXT_MAX_LENGTH}
            required
            error={errors.bleedingMl}
            editable={editable}
            focusSignal={state.focusSignal}
            shouldFocus={focus('bleedingMl')}
            testID="evaluation-bleeding-ml"
          />
          <ChoiceGroup
            label={FIELD_NAMES.method}
            options={options(BLEEDING_METHODS, METHOD_OPTION_LABELS)}
            value={form.method}
            onChange={(value) => state.select('method', value)}
            error={errors.method}
            testID="evaluation-method"
          />
          {state.infoNotices.map((notice) => (
            <View key={notice.id} testID={`evaluation-info-${notice.id}`}>
              <Notice message={notice.text} compact />
            </View>
          ))}
          <ChoiceGroup
            label={FIELD_NAMES.bleedingTime}
            options={options(BLEEDING_TIMES, BLEEDING_TIME_LABELS)}
            value={form.bleedingTime}
            onChange={(value) => state.select('bleedingTime', value)}
            required
            error={errors.bleedingTime}
            focusSignal={state.focusSignal}
            shouldFocus={focus('bleedingTime')}
            testID="evaluation-bleeding-time"
          />
        </View>

        <View style={styles.block} testID="evaluation-vitals">
          <Text variant="titleMedium" style={styles.blockTitle} accessibilityRole="header">
            {EVALUATION_TEXTS.vitalsBlock}
          </Text>
          <NumberField
            label={FIELD_LABELS.systolic}
            unit="mmHg"
            accessibilityLabel={FIELD_ACCESSIBILITY_LABELS.systolic}
            value={form.texts.systolic}
            onChangeText={(value) => state.setText('systolic', value)}
            keyboardType="number-pad"
            maxLength={TEXT_MAX_LENGTH}
            required
            error={errors.systolic}
            editable={editable}
            focusSignal={state.focusSignal}
            shouldFocus={focus('systolic')}
            testID="evaluation-systolic"
          />
          <NumberField
            label={FIELD_LABELS.diastolic}
            unit="mmHg"
            accessibilityLabel={FIELD_ACCESSIBILITY_LABELS.diastolic}
            value={form.texts.diastolic}
            onChangeText={(value) => state.setText('diastolic', value)}
            keyboardType="number-pad"
            maxLength={TEXT_MAX_LENGTH}
            required
            error={errors.diastolic}
            editable={editable}
            focusSignal={state.focusSignal}
            shouldFocus={focus('diastolic')}
            testID="evaluation-diastolic"
          />
          <NumberField
            label={FIELD_LABELS.heartRate}
            unit="lpm"
            accessibilityLabel={FIELD_ACCESSIBILITY_LABELS.heartRate}
            value={form.texts.heartRate}
            onChangeText={(value) => state.setText('heartRate', value)}
            keyboardType="number-pad"
            maxLength={TEXT_MAX_LENGTH}
            required
            error={errors.heartRate}
            editable={editable}
            focusSignal={state.focusSignal}
            shouldFocus={focus('heartRate')}
            testID="evaluation-heart-rate"
          />
          <ShockIndexBadge text={state.shockIndex} />
          <ShockIndexReference />
          <NumberField
            label={FIELD_NAMES.temperatureTenthsC}
            unit="°C"
            accessibilityLabel={FIELD_ACCESSIBILITY_LABELS.temperatureTenthsC}
            value={form.texts.temperature}
            onChangeText={(value) => state.setText('temperature', value)}
            keyboardType="decimal-pad"
            maxLength={TEXT_MAX_LENGTH}
            hint={EVALUATION_TEXTS.temperatureHint}
            error={errors.temperatureTenthsC}
            editable={editable}
            focusSignal={state.focusSignal}
            shouldFocus={focus('temperatureTenthsC')}
            testID="evaluation-temperature"
          />
        </View>

        <View style={styles.block} testID="evaluation-findings">
          <Text variant="titleMedium" style={styles.blockTitle} accessibilityRole="header">
            {EVALUATION_TEXTS.findingsBlock}
          </Text>
          <YesNoGroup
            label={FIELD_NAMES.abnormalUterineTone}
            optionLabels={{ yes: UTERINE_TONE_YES_LABEL, no: UTERINE_TONE_NO_LABEL }}
            value={form.abnormalUterineTone}
            onChange={(value) => state.select('abnormalUterineTone', value)}
            error={errors.abnormalUterineTone}
            testID="evaluation-uterine-tone"
          />
          <ChoiceGroup
            label={FIELD_NAMES.consciousness}
            options={options(CONSCIOUSNESS_LEVELS, CONSCIOUSNESS_LABELS)}
            value={form.consciousness}
            onChange={(value) => state.select('consciousness', value)}
            error={errors.consciousness}
            testID="evaluation-consciousness"
          />
          <ChoiceGroup
            label={FIELD_NAMES.skinColor}
            options={options(SKIN_COLORS, SKIN_COLOR_LABELS)}
            value={form.skinColor}
            onChange={(value) => state.select('skinColor', value)}
            error={errors.skinColor}
            testID="evaluation-skin-color"
          />
          <ChoiceGroup
            label={FIELD_NAMES.capillaryRefill}
            options={options(CAPILLARY_REFILLS, CAPILLARY_REFILL_LABELS)}
            value={form.capillaryRefill}
            onChange={(value) => state.select('capillaryRefill', value)}
            error={errors.capillaryRefill}
            testID="evaluation-capillary-refill"
          />
          <HemoglobinField
            value={form.texts.hemoglobin}
            view={state.hemoglobin}
            error={errors.hemoglobinTenthsGdl}
            editable={editable}
            onChangeText={(value) => state.setText('hemoglobin', value)}
            onToggle={state.toggleHemoglobin}
            focusSignal={state.focusSignal}
            shouldFocus={focus('hemoglobinTenthsGdl')}
          />
          <YesNoGroup
            label={FIELD_NAMES.collapseOrCoagulopathy}
            value={form.collapseOrCoagulopathy}
            onChange={(value) => state.select('collapseOrCoagulopathy', value)}
            error={errors.collapseOrCoagulopathy}
            testID="evaluation-collapse"
          />
        </View>

        {state.messages.map((message) => (
          <View key={message} testID="evaluation-message">
            <Notice message={message} />
          </View>
        ))}
        <RangeWarnings
          warnings={state.rangeWarnings}
          disabled={state.reviewing}
          onConfirm={() => {
            void state.confirmRanges();
          }}
          onCorrect={state.correctRanges}
        />
        {state.notice === null ? null : (
          <StatusNotice
            message={state.notice}
            actionLabel={EVALUATION_TEXTS.retry}
            onAction={() => {
              void state.submit();
            }}
          />
        )}
      </ScrollView>
      {/* Fuera del área desplazable: el botón principal se ve siempre. */}
      <View style={[styles.footer, { paddingBottom: footerPadding }]}>
        {closed || asking ? null : (
          <LargeButton
            label={state.reviewing ? EVALUATION_TEXTS.reviewing : EVALUATION_TEXTS.review}
            onPress={() => {
              void state.submit();
            }}
            disabled={state.reviewing || state.rulesUnavailable}
            testID="evaluation-review"
          />
        )}
        <LargeButton
          label={EVALUATION_TEXTS.back}
          onPress={onCancel}
          disabled={state.reviewing}
          variant="secondary"
          testID="evaluation-cancel"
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
    gap: 24,
  },
  title: {
    color: colors.authAction,
    fontWeight: '700',
  },
  text: {
    color: colors.authText,
  },
  block: {
    gap: 16,
  },
  blockTitle: {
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
