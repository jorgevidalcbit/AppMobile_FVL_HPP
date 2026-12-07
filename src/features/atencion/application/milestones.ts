/**
 * Reads the milestones of the stopwatch from the rules (HU-12, R-CR-05 to R-CR-30): the engine is
 * asked what MSG-14 would show with an attention confirmed a day ago and nothing delivered yet, and
 * every `MSG-14` alert it returns is one milestone (`hito`) with its intervention (`intervencion`).
 * That way the minutes and the texts have one source, the rules (`hitos_min`, `hito_N_texto`), and
 * a change of the rules changes the stopwatch with no change of code. Without rules or on any
 * failure of the engine the catalog is empty and the stopwatch simply has no milestones: the
 * attention never stops because of it (CA-E08.7).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { MotorPort } from '../../../core/motor';
import { MS_PER_MINUTE, normalizeMilestones, type Milestone } from '../domain';

const SCREEN = 'P-00';
const MESSAGE = 'MSG-14';
// Con un día transcurrido están vencidos todos los hitos del protocolo.
const HORIZON_MS = 24 * 60 * MS_PER_MINUTE;

const milestoneOf = (params: Readonly<Record<string, unknown>> | undefined): Milestone | null => {
  const minute = params?.hito;
  const intervention = params?.intervencion;
  return typeof minute === 'number' && typeof intervention === 'string'
    ? { minute, intervention }
    : null;
};

export const readMilestoneCatalog = (motor: MotorPort): readonly Milestone[] => {
  try {
    const state = motor.newSession({
      pantalla: SCREEN,
      ahora: HORIZON_MS,
      sesion: { hpp_confirmada: true, t_confirmacion: 0, hitos_notificados: [] },
    });
    const shown = motor.evaluate(state, SCREEN, 'mostrar', { registrarHistorial: false });
    const found = shown.alertas
      .filter((alert) => alert.msg === MESSAGE)
      .map((alert) => milestoneOf(alert.params))
      .filter((milestone): milestone is Milestone => milestone !== null);
    return normalizeMilestones(found);
  } catch {
    return [];
  }
};
