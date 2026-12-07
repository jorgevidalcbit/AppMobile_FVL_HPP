/**
 * Texts of the milestone alerts, the timeline of P-07 and the settings of the alerts (HU-12), in
 * Spanish. The sentence of each milestone is MSG-14 («Minuto {hito}: {intervención}.»), built by
 * `milestoneMessage` in the domain; the texts here are the ones around it.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { TimelineState } from '../domain';

export const MILESTONE_TEXTS = {
  noticeRegion: 'Aviso del cronómetro',
  close: 'Cerrar',
  // Aviso que venció mientras la app estaba cerrada o en segundo plano (CA-12.5).
  overdue: (minutes: number): string =>
    minutes < 1 ? 'Venció hace menos de un minuto.' : `Venció hace ${minutes} min.`,
  notificationsOff:
    'Las notificaciones del teléfono no están disponibles: los avisos de hitos solo se muestran con la app abierta. Puede activarlas en los ajustes del teléfono.',
  clockChanged:
    'Se detectó un cambio en la hora del teléfono. Los avisos ya entregados no se repiten.',
} as const;

export const TIMELINE_TEXTS = {
  title: 'Línea de tiempo del protocolo',
  region: 'Línea de tiempo del protocolo, minutos 5, 10, 15, 20 y 30',
  elapsed: (clock: string): string => `Tiempo transcurrido ${clock}`,
  states: {
    reached: 'Alcanzado',
    next: 'Próximo',
    pending: 'Pendiente',
  } satisfies Readonly<Record<TimelineState, string>>,
  minute: (minute: number): string => `Min ${minute}`,
  pointLabel: (minute: number, intervention: string, state: string): string =>
    `Minuto ${minute}: ${intervention}. ${state}`,
  settings: 'Configurar avisos',
  empty: 'La línea de tiempo aparece cuando se confirma la hemorragia.',
} as const;

export const ALERT_SETTINGS_TEXTS = {
  title: 'Avisos del cronómetro',
  intro:
    'Cada hito del protocolo (minutos 5, 10, 15, 20 y 30) se muestra siempre en pantalla. Aquí elige si además suena o vibra.',
  screenAlways: 'Aviso en pantalla: siempre activo',
  sound: 'Sonido',
  soundHelp: 'Suena en el teléfono al llegar un hito.',
  vibration: 'Vibración',
  vibrationHelp: 'Vibra al llegar un hito, aunque el teléfono esté en silencio.',
  stateOn: 'Activado',
  stateOff: 'Desactivado',
  iphoneNote:
    'En iPhone, con la app cerrada, la vibración de la notificación va junto con su sonido.',
  loadError: 'No se pudieron leer los ajustes. Se muestran los valores por omisión.',
  saveError: 'No se pudo guardar el cambio. Intente de nuevo.',
  back: 'Volver',
  switchLabel: (name: string, enabled: boolean): string =>
    `${name}: ${enabled ? 'activado' : 'desactivado'}`,
} as const;
