/**
 * Provisional summary of an attention: its level, the basic data of the patient, the last
 * evaluation (HU-03) and the actions of the care lane. It offers the clinical evaluation (P-03)
 * while there is none. An attention without a date of birth goes to P-02 first, and the summary
 * reads again every time it gets the focus back, so it shows what P-02 and P-04 just saved. Once
 * there is an evaluation it says the result of the diagnosis and opens it (P-05, HU-04); the session
 * gives the user the result is read for.
 *
 * @author Jorge Vidal Orozco
 * @version 1.3.0
 */

import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState, type ReactElement } from 'react';

import { AttentionSummaryScreen } from '../../../src/features/atencion';
import { useAuthStore } from '../../../src/features/authentication';

const backToHome = (): void => router.replace('/dashboard');

export default function AttentionSummaryRoute(): ReactElement {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const attentionId = Array.isArray(params.id) ? (params.id[0] ?? '') : (params.id ?? '');
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const [focusCount, setFocusCount] = useState(0);

  useFocusEffect(
    useCallback(() => {
      setFocusCount((count) => count + 1);
    }, []),
  );

  const editPatientData = useCallback((): void => {
    router.push(`/atencion/${attentionId}/paciente?modo=editar`);
  }, [attentionId]);
  const needsPatientData = useCallback((): void => {
    router.replace(`/atencion/${attentionId}/paciente`);
  }, [attentionId]);
  const startEvaluation = useCallback((): void => {
    router.push(`/atencion/${attentionId}/evaluacion`);
  }, [attentionId]);

  const viewDiagnosis = useCallback((): void => {
    router.push(`/atencion/${attentionId}/resultado`);
  }, [attentionId]);

  return (
    <AttentionSummaryScreen
      attentionId={attentionId}
      onBack={backToHome}
      refreshKey={focusCount.toString()}
      onEditPatientData={editPatientData}
      onNeedsPatientData={needsPatientData}
      onStartEvaluation={startEvaluation}
      userId={userId}
      onViewDiagnosis={viewDiagnosis}
    />
  );
}
