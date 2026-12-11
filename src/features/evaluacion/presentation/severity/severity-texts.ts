/**
 * Texts of P-06 «Severidad y estadio» (HU-07), in Spanish. The notice MSG-11 comes from the rules
 * engine at run time and is not copied here. The texts marked as proposed are pending confirmation
 * by the Fundación (P06-S02, P06-S03); the findings use the labels of the evaluation, so the person
 * reads what was typed in P-03. «Iniciar manejo inmediato» opens P-07 (HU-11). No text here names
 * the patient.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { Stage } from '../../../atencion';

export const STAGE_LABELS: Readonly<Record<Stage, string>> = {
  1: 'Estadio I',
  2: 'Estadio II',
  3: 'Estadio III',
};

export const SEVERITY_TEXTS = {
  title: 'Severidad y estadio',
  loading: 'Leyendo el estadio…',
  // P06-S02 y P06-S03 (propuestos): de dónde sale cada estadio, con el dato que lo explica.
  byIc: (stage: string, ic: string): string => `Por IC: ${stage} (IC ${ic})`,
  byIcWithoutValue: (stage: string): string => `Por IC: ${stage}`,
  byVolume: (stage: string, volumeMl: number): string =>
    `Por volumen: ${stage} (${volumeMl.toString()} mL)`,
  byVolumeNone: (volumeMl: number): string =>
    `Por volumen: sin estadio (${volumeMl.toString()} mL)`,
  // P06-S04: hallazgos informativos de la última evaluación; no deciden el estadio.
  findingsTitle: 'Hallazgos clínicos registrados',
  findingsNote: 'Son informativos: no cambian el estadio.',
  // P06-S06 (HU-10): el título del banner de la marca; el aviso que lo acompaña es MSG-13 del motor.
  massiveTitle: 'Hemorragia masiva',
  // Estadio III sin peso (HUHPP_006, escenario 3): se pide para la dosis de norepinefrina por kg.
  weightMissing:
    'Registre el peso: se necesita para calcular la dosis de norepinefrina por kilogramo.',
  registerWeight: 'Registrar peso',
  registerWeightHint: 'Abre los datos básicos de la atención para registrar el peso',
  startManagement: 'Iniciar manejo inmediato',
  startManagementHint: 'Abre el manejo inmediato del estadio',
  undetermined: 'Todavía no se asignó un estadio.',
  readError: 'No se pudo leer el estadio. Intente de nuevo.',
  notFound: 'No se encontró esta atención en este equipo.',
  rulesUnavailable:
    'Las reglas clínicas no están disponibles en este dispositivo. No se puede calcular el estadio; avise al equipo técnico.',
  retry: 'Reintentar',
  // P-06 no tiene cabecera nativa ni gesto de regreso: lleva su propio camino de vuelta a P-05.
  backToResult: 'Volver al resultado',
  backToResultHint: 'Deja el estadio y vuelve al resultado del diagnóstico',
} as const;
