/**
 * Texts of P-05 «Resultado del diagnóstico» (HU-04), in Spanish. The notices MSG-08, MSG-09 and
 * MSG-34 come from the rules engine at run time and are not copied here. MSG-31, the confirmation of
 * the closing, is an interface message of the rules JSON: its text is copied (the interface owns it)
 * and a test compares it with the JSON, so a change in the rules cannot leave the dialog asking
 * something else. The texts marked as proposed are pending confirmation by the Fundación (V-49,
 * P05-S02, MSG-31). No text here names the patient.
 *
 * @author Jorge Vidal Orozco
 * @version 1.2.0
 */

import { isAppError } from '../../../../core/errors/app-error';
import { errorMessage } from '../../../../core/errors/error-catalog';

export const DIAGNOSIS_TEXTS = {
  title: 'Resultado del diagnóstico',
  loading: 'Leyendo el resultado…',
  confirmedTitle: 'Hemorragia confirmada',
  notMetTitle: 'No cumple con la definición',
  // P05-S02 (propuesto): el criterio que confirmó y, con B, los signos anormales de esa medición.
  // El criterio A exige a la vez 500 mL o más y un tiempo de sangrado menor de 2 horas (HUHPP_004).
  criterionA: 'Criterio A: volumen de 500 mL o más con tiempo de sangrado menor de 2 horas.',
  criterionB: (signs: string): string =>
    `Criterio B: volumen de 300 mL o más con al menos un signo anormal: ${signs}.`,
  confirmedAt: (clock: string): string => `Hora de confirmación: ${clock}`,
  undetermined: 'Todavía no hay una evaluación confirmada.',
  evaluate: 'Evaluación clínica',
  viewSeverity: 'Ver severidad',
  viewSeverityHint: 'Abre la determinación de la severidad de la hemorragia',
  reevaluate: 'Reevaluar',
  reevaluateHint: 'Abre una evaluación clínica nueva',
  closeAttention: 'Cerrar atención',
  closeAttentionHint: 'Pide confirmar el cierre de la atención',
  // MSG-31 (propuesto): pregunta y botones; la prueba de paridad la compara con el JSON de reglas.
  confirmClose: '¿Confirma el cierre de la atención?',
  close: 'Cerrar',
  cancel: 'Cancelar',
  closing: 'Cerrando…',
  closedNote: 'La atención está cerrada: el resultado es solo de lectura.',
  closeNotAllowed: 'No se puede cerrar la atención con este resultado.',
  alreadyClosed: 'La atención ya estaba cerrada.',
  closeError:
    'No se pudo cerrar la atención. Revise la conexión de almacenamiento e intente de nuevo.',
  readError: 'No se pudo leer el resultado. Intente de nuevo.',
  notFound: 'No se encontró esta atención en este equipo.',
  rulesUnavailable:
    'Las reglas clínicas no están disponibles en este dispositivo. No se puede calcular el diagnóstico; avise al equipo técnico.',
  retry: 'Reintentar',
  back: 'Volver',
  // Sin cabecera nativa ni gesto de regreso, P-05 lleva su propio camino de vuelta al resumen.
  backToSummary: 'Volver al resumen',
  backToSummaryHint: 'Deja el resultado y vuelve al resumen de la atención',
} as const;

// Un disco lleno se dice aparte porque el usuario puede resolverlo; el resto, con el texto general.
export const closeErrorMessage = (error: unknown): string =>
  isAppError(error) && error.code === 'storage-full'
    ? errorMessage('N-27')
    : DIAGNOSIS_TEXTS.closeError;
