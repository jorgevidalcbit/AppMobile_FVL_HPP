/**
 * Texts of P-07 «Manejo inmediato» (HU-11); those of P-08 are in `abcde-texts.ts` (HU-14). The
 * names of the positions come from the stories; the messages of the leader field are proposed
 * (V-36 supuesto) and wait for the confirmation of the Fundación.
 *
 * @author Jorge Vidal Orozco
 * @version 1.2.0
 */

import { MAX_LEADER_LENGTH, type ComplexityLevel, type LeaderError } from '../../atencion';

export type PositionId = 'LEADER' | 'CIRCULATING' | 'HEAD' | 'ARMS' | 'UTERUS';

export const MANAGEMENT_TEXTS = {
  title: 'Manejo inmediato',
  loading: 'Cargando el manejo…',
  notFound: 'No se encontró la atención en este dispositivo.',
  readError: 'No se pudo leer el manejo. Intente de nuevo.',
  retry: 'Reintentar',
  // Primera acción del manejo (CA-11.1).
  firstAction: 'Defina el Líder y establezca las posiciones',
  positionsTitle: 'Posiciones del equipo',
  leaderLabel: 'Líder de la atención (opcional)',
  leaderAccessibilityLabel: 'Líder de la atención, opcional',
  leaderHelp: 'Escriba solo el nombre o el cargo. No escriba datos de la paciente.',
  done: 'Hecho',
  doneHint: 'Marca que el equipo ya está en sus posiciones y guarda la hora.',
  startAbcde: 'Iniciar ABCDE',
  startAbcdeHint: 'Abre el ABCDE. No hace falta haber presionado Hecho ni escribir el líder.',
  back: 'Volver al estadio',
  backHint: 'Vuelve a la severidad y el estadio.',
  closed: 'La atención está cerrada: el manejo solo se consulta.',
  saveFailed: 'No se pudo guardar. Intente de nuevo.',
  limitReached: 'Se alcanzó el máximo de cambios del manejo en esta atención.',
} as const;

export const LEADER_ERROR_TEXTS: Readonly<Record<LeaderError, string>> = {
  LEADER_TOO_LONG: `El líder admite hasta ${MAX_LEADER_LENGTH.toString()} caracteres.`,
  LEADER_INVALID:
    "Use letras, números, espacios y los signos . , ' ( ) / - ; empiece con una letra o un número.",
};

// Segunda acción de P-07 (HU-12, CA-12.12): el cronómetro ya corre desde la confirmación; el texto del flujograma
// cambia con el nivel (FL-B12 y FL-M10).
export const verifyTimeText = (level: ComplexityLevel): string =>
  level === 'LOW'
    ? 'Verifique la hora, inicie el cronómetro y el ABCDE'
    : 'Verifique la hora, inicie el cronómetro y piense en los tiempos de intervención';

export const doneAtText = (clock: string): string => `Hecho a las ${clock}`;

// Nombre de cada posición: en baja complejidad el útero se nombra junto a la fuente de sangrado (CA-11.2).
export const positionLabel = (id: PositionId, level: ComplexityLevel): string => {
  switch (id) {
    case 'LEADER':
      return 'Líder';
    case 'CIRCULATING':
      return 'Circulante';
    case 'HEAD':
      return 'Cabeza';
    case 'ARMS':
      return 'Brazos';
    case 'UTERUS':
      return level === 'LOW' ? 'Útero o fuente de sangrado' : 'Útero';
  }
};

export const positionsHeading = (level: ComplexityLevel): string =>
  level === 'LOW' ? 'Posiciones en baja complejidad' : 'Posiciones en mediana y alta complejidad';
