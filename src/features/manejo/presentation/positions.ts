/**
 * Positions of the team around the patient (HU-11, CA-11.2, CA-11.8) and the spoken description of
 * the diagram. In low complexity they are four (head, arms, uterus or source of bleeding, and the
 * leader); in medium and high complexity they are five and add the circulating nurse. The order is
 * the one of the stories. The images of the Fundación are pending (REC), so the diagram is built
 * from these data. Pure code.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ComplexityLevel } from '../../atencion';
import { positionLabel, type PositionId } from './management-texts';

const LOW_POSITIONS: readonly PositionId[] = ['HEAD', 'ARMS', 'UTERUS', 'LEADER'];
const MEDIUM_HIGH_POSITIONS: readonly PositionId[] = [
  'LEADER',
  'CIRCULATING',
  'HEAD',
  'ARMS',
  'UTERUS',
];

export const positionsForLevel = (level: ComplexityLevel): readonly PositionId[] =>
  level === 'LOW' ? LOW_POSITIONS : MEDIUM_HIGH_POSITIONS;

// Lectura del diagrama para el lector de pantalla: la misma lista, en orden y numerada.
export const positionsAltText = (level: ComplexityLevel): string => {
  const ordered = positionsForLevel(level).map(
    (id, index) => `${(index + 1).toString()}. ${positionLabel(id, level)}`,
  );
  return `Diagrama de las posiciones del equipo alrededor de la paciente: ${ordered.join('; ')}.`;
};
