/**
 * Contracts of the milestone alerts of the stopwatch (HU-12): what is kept on the device about the
 * timer of an attention (milestones delivered, last instant seen, clock changes), the preferences
 * of the alert, and the notifier that schedules the local notifications of the operating system.
 * Nothing here is clinical data and none of it is synchronized (D12-03): it is device state.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { Reader, Tx } from '../../../core/database/unit-of-work';
import type { AlertPreferences, ClockChange } from '../domain';

export type TimerRecord = {
  readonly attentionId: string;
  // Último instante en que la app vio la atención con el cronómetro en marcha.
  readonly lastSeenAt: number | null;
  // Cuándo se avisó que las notificaciones estaban negadas (se avisa una vez, CA-12.8).
  readonly permissionNoticeAt: number | null;
};

export type MilestoneRepository = {
  readonly deliveredOf: (reader: Reader, attentionId: string) => Promise<readonly number[]>;
  readonly markDelivered: (
    tx: Tx,
    attentionId: string,
    minutes: readonly number[],
    deliveredAt: number,
  ) => Promise<void>;
  readonly timerOf: (reader: Reader, attentionId: string) => Promise<TimerRecord | null>;
  readonly touch: (tx: Tx, attentionId: string, lastSeenAt: number) => Promise<void>;
  readonly markPermissionNotice: (tx: Tx, attentionId: string, at: number) => Promise<void>;
  readonly recordClockChange: (tx: Tx, changeId: string, change: ClockChange) => Promise<void>;
  readonly clockChangesOf: (reader: Reader, attentionId: string) => Promise<readonly ClockChange[]>;
  readonly settingOf: (reader: Reader, key: string) => Promise<string | null>;
  readonly saveSetting: (tx: Tx, key: string, value: string) => Promise<void>;
};

export type NotificationPermission = 'granted' | 'denied' | 'undetermined';

export type ScheduledMilestone = {
  readonly minute: number;
  readonly fireAt: number;
  // Título genérico y texto del aviso (MSG-14, el mismo que se muestra en pantalla). La notificación puede
  // verse con el teléfono bloqueado: no lleva ningún dato de la paciente.
  readonly title: string;
  readonly body: string;
};

export type MilestoneNotifier = {
  // Estado del permiso de notificaciones, sin pedirlo.
  readonly permission: () => Promise<NotificationPermission>;
  readonly requestPermission: () => Promise<NotificationPermission>;
  // Deja programados exactamente estos avisos para la atención (reemplaza los anteriores).
  readonly schedule: (
    attentionId: string,
    entries: readonly ScheduledMilestone[],
    preferences: AlertPreferences,
  ) => Promise<void>;
  // Cancela lo programado de la atención y quita de la bandeja lo ya mostrado.
  readonly cancel: (attentionId: string) => Promise<void>;
  // Quita de la bandeja lo ya mostrado de la atención, sin tocar lo programado.
  readonly dismiss: (attentionId: string) => Promise<void>;
  // Vuelve a programar lo pendiente con otras preferencias de sonido y vibración.
  readonly reapply: (preferences: AlertPreferences) => Promise<void>;
};
