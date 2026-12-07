/**
 * The notices that ask the user to contact the Hospital Padrino (HU-13), read from the state the rules
 * engine rebuilds from the saved measurements. On P-05 it is MSG-34 (HPP confirmed, any level and
 * stage, R-PD-01); on P-07 it is MSG-15 and MSG-16 of low complexity in stage II or III (R-PD-02,
 * R-RM-01), shown only when the rules make the contact of the stage visible (R-VI-01). In medium or
 * high complexity the rules give nothing on P-07, so nothing is shown (CA-13.8). The texts are the
 * engine's: this module copies none. Pure code apart from the engine call.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { EstadoSesion, ItemMensaje, MotorPort } from '../../../core/motor';
import type { ContactScreen } from '../domain';

export type ContactNoticeId = 'MSG-34' | 'MSG-15' | 'MSG-16';

export type ContactNotice = {
  readonly id: ContactNoticeId;
  readonly text: string;
  readonly critical: boolean;
};

// Los avisos de cada pantalla, en el orden en que se muestran: la remisión de urgencia vital primero.
const NOTICE_IDS: Readonly<Record<ContactScreen, readonly ContactNoticeId[]>> = {
  'P-05': ['MSG-34'],
  'P-07': ['MSG-15', 'MSG-16'],
};

// Visibilidad del contacto por estadio en P-07 (R-VI-01).
const STAGE_VISIBILITY_KEY = 'contacto_padrino_estadio';

export type ReadContactNoticesInput = {
  readonly motor: MotorPort;
  // Estado reconstruido con todas las mediciones (`reconstructState`).
  readonly state: EstadoSesion;
  readonly screen: ContactScreen;
};

export const readContactNotices = ({
  motor,
  state,
  screen,
}: ReadContactNoticesInput): readonly ContactNotice[] => {
  const shown = motor.evaluate({ ...state, pantalla: screen }, screen, 'mostrar', {
    registrarHistorial: false,
  });
  if (screen === 'P-07' && shown.visibilidad[STAGE_VISIBILITY_KEY]?.visible !== true) {
    return [];
  }
  const items: readonly ItemMensaje[] = [...shown.alertas, ...shown.remisiones];
  return NOTICE_IDS[screen].flatMap((id) => {
    const item = items.find((candidate) => candidate.msg === id);
    return item === undefined
      ? []
      : [{ id, text: item.texto, critical: item.severidad === 'critica' }];
  });
};
