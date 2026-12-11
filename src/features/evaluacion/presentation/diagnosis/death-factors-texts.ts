/**
 * Texts of the notice «Probabilidad de muerte» (HU-09, HUHPP_007), in Spanish: the title, the opening
 * sentence and the seven labels of the flowchart box (RN-09.1). They are the interface's own text, not
 * an engine notice, and they only inform: nothing is marked or calculated (V-53).
 *
 * @author Jorge Vidal Orozco
 * @version 2.0.0
 */

import type { DeathFactorId } from '../../../atencion';

export const DEATH_FACTORS_TEXTS = {
  title: 'Probabilidad de muerte',
  // Frase de apertura del aviso (HUHPP_007, escenario 1).
  reminder: 'Recuerde revisar la Probabilidad de muerte',
} as const;

export const DEATH_FACTOR_LABELS: Readonly<Record<DeathFactorId, string>> = {
  'third-stage': 'No realizar manejo activo del tercer periodo del parto',
  hemoglobin: 'Hemoglobina menor a 10',
  'shock-index': 'IC mayor a 1,4',
  'base-deficit': 'Déficit de base mayor a -10',
  'management-delay': 'Inicio del manejo con más de 20 minutos de sangrado',
  'major-surgery': 'Procedimiento quirúrgico mayor',
  fibrinogen: 'Fibrinógeno menor a 200',
};
