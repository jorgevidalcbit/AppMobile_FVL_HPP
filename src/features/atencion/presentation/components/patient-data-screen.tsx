/**
 * P-02 «Datos de la paciente» (HU-02): the date of birth (required) and the weight (optional) of
 * the patient, and nothing else; there is no field for the name, document or contact (BR-DB-05).
 * «Continuar» saves them with their audit and goes on; a missing or future date shows MSG-02 or
 * MSG-03 on the field and keeps the user here; a value out of range asks for «Confirmar» or
 * «Corregir» (MSG-04) and never blocks. The same screen edits the data from the summary. It lives
 * under the persistent header of the attention, which already takes the top inset.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Clock } from '../../../../core/runtime/clock';
import { colors } from '../../../../core/theme';
import { LargeButton } from '../../../../shared/ui/large-button';
import { StatusNotice } from '../../../../shared/ui/status-notice';
import { ATTENTION_TEXTS } from '../attention-texts';
import { useAttentionReadOnly } from '../read-only-context';
import { PATIENT_TEXTS } from '../patient-texts';
import { useKeyboardInset } from '../use-keyboard-inset';
import {
  usePatientData,
  type LoadPatientDataFn,
  type SavePatientDataFn,
} from '../use-patient-data';
import { BirthDateField } from './birth-date-field';
import { RangeConfirmation } from './range-confirmation';
import { VisitDateTime } from './visit-date-time';
import { WeightField } from './weight-field';

export type PatientDataScreenProps = {
  readonly attentionId: string;
  readonly userId: string | null;
  // Edición desde el resumen: el botón dice «Guardar» en lugar de «Continuar».
  readonly editing?: boolean;
  readonly onSaved: () => void;
  readonly onCancel: () => void;
  readonly requestSync?: () => void;
  // Solo para pruebas.
  readonly load?: LoadPatientDataFn;
  readonly save?: SavePatientDataFn;
  readonly clock?: Clock;
};

export const PatientDataScreen = ({
  attentionId,
  userId,
  editing = false,
  onSaved,
  onCancel,
  requestSync,
  load,
  save,
  clock,
}: PatientDataScreenProps): ReactElement => {
  const insets = useSafeAreaInsets();
  const keyboardInset = useKeyboardInset();
  const closed = useAttentionReadOnly();
  const state = usePatientData({ attentionId, userId, onSaved, requestSync, load, save, clock });
  const readOnly = closed || state.readOnly;
  const asking = state.pending.length > 0;
  // Con el teclado abierto este cubre la zona segura: no hace falta dejarle espacio.
  const footerPadding = keyboardInset > 0 ? 16 : Math.max(insets.bottom, 16);

  if (state.status !== 'ready') {
    return (
      <View style={styles.root} testID="patient-data-screen">
        <View style={styles.content}>
          <Text variant="titleMedium" style={styles.text} testID="patient-data-status">
            {state.status === 'loading' ? PATIENT_TEXTS.loading : PATIENT_TEXTS.notFound}
          </Text>
        </View>
        <View style={[styles.footer, { paddingBottom: footerPadding }]}>
          <LargeButton
            label={PATIENT_TEXTS.back}
            onPress={onCancel}
            variant="secondary"
            testID="patient-data-cancel"
          />
        </View>
      </View>
    );
  }

  const editable = !readOnly && !state.submitting;
  return (
    <View style={[styles.root, { paddingBottom: keyboardInset }]} testID="patient-data-screen">
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        // El teclado numérico de iOS no tiene tecla «Listo»: arrastrar el contenido lo cierra.
        keyboardDismissMode={Platform.OS === 'ios' ? 'on-drag' : 'interactive'}
        testID="patient-data-scroll"
      >
        <Text variant="headlineMedium" style={styles.title} accessibilityRole="header">
          {PATIENT_TEXTS.title}
        </Text>
        <BirthDateField
          fields={state.fields}
          error={state.errors.birthDate}
          ageYears={state.ageYears}
          editable={editable}
          onChange={state.setField}
          focusSignal={state.focusSignal}
          shouldFocus={state.focusField === 'birthDate'}
        />
        <WeightField
          value={state.fields.weight}
          error={state.errors.weight}
          editable={editable}
          onChange={state.setField}
          onSubmit={() => {
            void state.submit();
          }}
          focusSignal={state.focusSignal}
          shouldFocus={state.focusField === 'weight'}
        />
        {/* HUHPP_002: la fecha y hora de la visita se muestran en el formulario y no se editan. */}
        {state.visitDateTime === null ? null : <VisitDateTime value={state.visitDateTime} />}
        <RangeConfirmation
          warnings={state.pending}
          disabled={state.submitting}
          onConfirm={() => {
            void state.confirm();
          }}
          onCorrect={state.correct}
        />
        {readOnly ? (
          <Text variant="bodyMedium" style={styles.text} testID="patient-data-read-only">
            {PATIENT_TEXTS.closed}
          </Text>
        ) : null}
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
      <View style={[styles.footer, { paddingBottom: footerPadding }]}>
        {readOnly || asking ? null : (
          <LargeButton
            label={
              state.submitting
                ? PATIENT_TEXTS.saving
                : editing
                  ? PATIENT_TEXTS.save
                  : PATIENT_TEXTS.next
            }
            onPress={() => {
              void state.submit();
            }}
            disabled={state.submitting}
            testID="patient-data-submit"
          />
        )}
        <LargeButton
          label={PATIENT_TEXTS.back}
          onPress={onCancel}
          disabled={state.submitting}
          variant="secondary"
          testID="patient-data-cancel"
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
  footer: {
    paddingHorizontal: 24,
    paddingTop: 8,
    gap: 12,
    backgroundColor: colors.authBackground,
  },
});
