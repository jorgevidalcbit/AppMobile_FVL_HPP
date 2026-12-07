/**
 * Public surface of the evaluation module (clinical module M2, HU-03, HU-04, HU-06, E-09 and HU-07):
 * the two screens of the evaluation, the diagnosis result P-05, the severity and stage P-06 (whose
 * «Iniciar manejo inmediato» opens the management of HU-11), the consultation aids of P-06 (HU-08), the
 * history of measurements P-13 and nothing else. It depends only on the
 * core `atencion`, through its public surface; no screen here knows the rules engine or the
 * database.
 *
 * @author Jorge Vidal Orozco
 * @version 1.5.0
 */

export { EvaluationScreen } from './presentation/components/evaluation-screen';
export { EvaluationSummaryScreen } from './presentation/components/evaluation-summary-screen';
export { useEvaluationDraftStore } from './presentation/evaluation-draft-store';
export { DiagnosisScreen } from './presentation/diagnosis/diagnosis-screen';
export { AidScreen } from './presentation/aids/aid-screen';
export { HistoryScreen } from './presentation/history/history-screen';
export { SeverityScreen } from './presentation/severity/severity-screen';
