/**
 * Texts of the screens of the attention flow (P-01 and the provisional summary), in Spanish. The
 * message MSG-01 and the messages of a failed save live here so every screen says the same.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import { isAppError } from '../../../core/errors/app-error';
import { errorMessage } from '../../../core/errors/error-catalog';
import type { LaneAction } from '../domain';

// MSG-01 (CA-01.2): se muestra tal cual y no se crea nada.
export const LEVEL_REQUIRED_MESSAGE =
  'Seleccione el nivel de complejidad del hospital para continuar.';

export const LANE_ACTION_LABELS: Readonly<Record<LaneAction, string>> = {
  'severity-aids': 'Ayudas de severidad',
  'arterial-gases': 'Gases arteriales',
  'tamponade-test': 'Prueba de taponamiento',
  'surgical-control': 'Control quirúrgico',
  'massive-transfusion-package': 'Paquete de transfusión masiva',
};

export const ATTENTION_TEXTS = {
  newTitle: 'Inicio de la atención',
  levelGroup:
    'Seleccione el nivel de complejidad para cargar la ruta clínica y las intervenciones habilitadas',
  levelHint: 'Elija una opción para continuar',
  visitDateTime: 'Fecha y hora de la visita',
  visitDateTimeHint: 'Se registra sola',
  visitDateTimeLabel: (value: string): string => `Fecha y hora de la visita: ${value}`,
  start: 'Iniciar atención',
  saving: 'Guardando…',
  cancel: 'Volver',
  retry: 'Reintentar',
  summaryTitle: 'Atención en curso',
  summaryLevel: 'Nivel de complejidad',
  summaryActions: 'Acciones disponibles al confirmar la HPP',
  summaryActionsNote: 'Se activan cuando se confirme la hemorragia posparto.',
  summaryNotFound: 'No se encontró esta atención en este equipo.',
  summaryBack: 'Volver al inicio',
  summaryLoading: 'Cargando la atención…',
  openAttentions: 'Atenciones abiertas',
  continue: 'Continuar',
  continueNamed: (code: string): string => `Continuar la atención ${code}`,
  openedAt: (value: string): string => `Inicio ${value}`,
  // Evaluación clínica (HU-03) en el resumen.
  startEvaluation: 'Evaluación clínica',
  startEvaluationHint: 'Abre la evaluación clínica de la paciente',
  evaluationTitle: 'Evaluación registrada',
  evaluationBleeding: 'Sangrado',
  evaluationPressure: 'Presión arterial',
  evaluationHeartRate: 'Frecuencia cardíaca',
  evaluationShockIndex: 'Índice de choque',
  evaluationShockIndexMissing: 'Sin calcular',
  evaluationAt: 'Hora de la última evaluación',
  evaluationCount: (total: number): string =>
    `${total.toString()} ${total === 1 ? 'evaluación registrada' : 'evaluaciones registradas'}`,
  evaluationPending: 'Aún no se registra una evaluación clínica.',
  // Resultado del diagnóstico (HU-04) en el resumen.
  diagnosisTitle: 'Resultado del diagnóstico',
  diagnosisConfirmed: (criterion: string | null): string =>
    criterion === null ? 'Hemorragia confirmada' : `Hemorragia confirmada (criterio ${criterion})`,
  diagnosisNotMet: 'No cumple con la definición',
  viewDiagnosis: 'Ver resultado',
  viewDiagnosisHint: 'Abre el resultado del diagnóstico de la hemorragia posparto',
  closedNotMet: 'Atención cerrada: No cumple con la definición',
  closedGeneric: 'Atención cerrada',
} as const;

// Un disco lleno se dice aparte porque el usuario puede resolverlo; el resto, con el mensaje general.
export const saveErrorMessage = (error: unknown): string =>
  isAppError(error) && error.code === 'storage-full' ? errorMessage('N-27') : errorMessage('N-26');
