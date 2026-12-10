/**
 * Texts of the persistent header P-00, in Spanish.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import type { ComplexityLevel, HeaderAction, HeaderStage } from '../domain';

export const LEVEL_LABELS: Readonly<Record<ComplexityLevel, string>> = {
  LOW: 'Hospital de baja complejidad',
  MEDIUM_HIGH: 'Hospital de mediana / alta complejidad',
};

// El estadio se dice con texto además del color (CA-E06.6).
export const STAGE_LABELS: Readonly<Record<HeaderStage, string>> = {
  1: 'Estadio I',
  2: 'Estadio II',
  3: 'Estadio III',
};

export const ACTION_LABELS: Readonly<Record<HeaderAction, string>> = {
  reevaluate: 'Reevaluar',
  history: 'Historial',
  'contact-padrino': 'Contactar Hospital Padrino',
};

export const HEADER_TEXTS = {
  region: 'Datos de la atención',
  codeLabel: (code: string): string => `Código de atención ${code}`,
  ic: 'IC',
  icLabel: (ic: string): string => `Índice de choque ${ic}`,
  volume: 'Volumen',
  volumeText: (volumeMl: number): string => `${volumeMl} mL`,
  volumeLabel: (volumeMl: number): string => `Volumen ${volumeMl} mililitros`,
  massive: 'Hemorragia masiva',
  stopwatchLabel: 'Cronómetro de la atención',
  nextMilestone: (minute: number, label: string): string =>
    `Próximo hito: ${label} (minuto ${minute})`,
  milestoneReached: (label: string): string => `Hito alcanzado: ${label}`,
  seeMore: 'Ver más',
  seeLess: 'Ver menos',
  noticeClose: 'Cerrar',
} as const;
