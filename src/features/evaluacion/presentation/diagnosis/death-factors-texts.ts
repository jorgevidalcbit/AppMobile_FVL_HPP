/**
 * Texts of the box «Probabilidad de muerte» of P-05 (HU-09), in Spanish. The seven labels are the
 * ones of the flowchart box (RN-09.1); they are the interface's own text, not an engine notice. The
 * thresholds are written in the labels as the flowchart gives them (hemoglobin ≤ 10, shock index
 * > 1.4, and so on); the highlighting is decided by the engine, never by these texts. The notes about
 * the factors without field are proposed and wait for the Fundación (V-12, V-44).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { DeathFactorId } from '../../../atencion';

export const DEATH_FACTORS_TEXTS = {
  title: 'Probabilidad de muerte',
  // Una sola frase para quien oye la lista: cuántos factores se marcaron.
  none: 'Ningún factor marcado con los datos de la última medición.',
  count: (n: number): string =>
    n === 1
      ? '1 factor presente según la última medición.'
      : `${n} factores presentes según la última medición.`,
  present: 'Presente',
  noField: 'Sin dato en la app',
  // Se dice a quien lee la lista, no solo a quien la oye (V-12: nada se infiere).
  note: 'La app solo marca la hemoglobina y el índice de choque con los datos de la evaluación. Los demás factores deben valorarse en la atención y no se marcan automáticamente.',
  // Para el lector de pantalla.
  presentA11y: 'presente',
  absentA11y: 'sin marcar',
  noFieldA11y: 'sin dato en la app, sin marcar',
} as const;

export const DEATH_FACTOR_LABELS: Readonly<Record<DeathFactorId, string>> = {
  'third-stage': 'No realizar manejo activo del tercer periodo del parto',
  hemoglobin: 'Hemoglobina menor o igual a 10',
  'shock-index': 'IC mayor a 1,4',
  'base-deficit': 'Déficit de base mayor a -10',
  'management-delay': 'Inicio del manejo con más de 20 minutos de sangrado',
  'major-surgery': 'Procedimiento quirúrgico mayor',
  fibrinogen: 'Fibrinógeno menor a 200',
};
