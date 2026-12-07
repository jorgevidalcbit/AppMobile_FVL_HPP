/**
 * Milestone alerts of the stopwatch (HU-12). It decides, from the confirmation instant, the clock
 * and what was already delivered, which milestone the app must show now (`check`), keeps the local
 * notifications of the operating system in step with it (`start`, `stop`) and records a manual
 * change of the device clock. Nothing here is clinical state: the start of the stopwatch is the
 * confirmation instant that the rules give, and what was delivered is device state kept so that a
 * milestone is never announced twice, not even across a restart (CA-12.5, CA-12.10, CA-12.15).
 *
 * `check` is called every second by the screen, so what it already knows (delivered milestones,
 * the preferences, the last instant written) is kept in memory per attention and the database is
 * only written when something changes or every 30 seconds to remember when the attention was last
 * seen. The first call after the app starts counts as a reopening (CA-12.10, CA-12.11).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { Reader, UnitOfWork } from '../../../core/database/unit-of-work';
import type { MotorState } from '../../../core/motor';
import type { Clock } from '../../../core/runtime/clock';
import type { IdGenerator } from '../../../core/runtime/id-generator';
import {
  alertOf,
  backwardShiftSince,
  clockShiftBetween,
  DEFAULT_ALERT_PREFERENCES,
  dueInstantOf,
  dueMilestones,
  elapsedSince,
  milestoneMessage,
  parseAlertPreferences,
  serializeAlertPreferences,
  upcomingMilestones,
  type AlertPreferences,
  type ClockChange,
  type ClockSample,
  type Milestone,
  type MilestoneAlert,
} from '../domain';
import { readMilestoneCatalog } from './milestones';
import type {
  MilestoneNotifier,
  MilestoneRepository,
  NotificationPermission,
} from './milestone-ports';

export const ALERT_PREFERENCES_KEY = 'alert_preferences';
export const NOTIFICATION_TITLE = 'Cronómetro de la atención HPP';
// Cada cuánto se anota en la base cuándo se vio por última vez la atención.
export const HEARTBEAT_MS = 30_000;

export type StartResult = {
  // Estado de las notificaciones del sistema; `unavailable` si el dispositivo no las puede programar.
  readonly notifications: NotificationPermission | 'unavailable';
  // Hay que avisarle al usuario, una sola vez por atención, que las notificaciones no están disponibles.
  readonly showNotificationsNotice: boolean;
};

export type CheckResult = {
  readonly alert: MilestoneAlert | null;
  readonly preferences: AlertPreferences;
  // Cambio manual de la hora del dispositivo detectado en esta llamada (ya registrado).
  readonly clockChange: ClockChange | null;
};

export type MilestoneService = {
  readonly catalog: () => readonly Milestone[];
  readonly preferences: () => Promise<AlertPreferences>;
  readonly savePreferences: (preferences: AlertPreferences) => Promise<void>;
  readonly start: (attentionId: string, startedAt: number) => Promise<StartResult>;
  readonly check: (attentionId: string, startedAt: number) => Promise<CheckResult>;
  readonly stop: (attentionId: string) => Promise<void>;
};

export type MilestoneServiceDeps = {
  readonly unitOfWork: UnitOfWork;
  readonly repository: MilestoneRepository;
  readonly reader: () => Promise<Reader>;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly motor: () => MotorState;
  readonly notifier: MilestoneNotifier;
  // Reloj monotónico en milisegundos; no cambia si alguien mueve la hora del teléfono.
  readonly monotonic: () => number;
};

type Memory = {
  delivered: number[];
  lastSeenAt: number | null;
  lastWrittenAt: number | null;
  permissionNoticeAt: number | null;
  sample: ClockSample | null;
  reopening: boolean;
};

export const createMilestoneService = (deps: MilestoneServiceDeps): MilestoneService => {
  const memory = new Map<string, Memory>();
  let cachedPreferences: AlertPreferences | null = null;
  let cachedCatalog: {
    readonly version: string;
    readonly milestones: readonly Milestone[];
  } | null = null;

  const catalog = (): readonly Milestone[] => {
    try {
      const state = deps.motor();
      if (state.status !== 'ready') {
        return [];
      }
      const version = `${state.motor.rulesVersion}|${state.motor.motorVersion}`;
      if (cachedCatalog === null || cachedCatalog.version !== version) {
        cachedCatalog = { version, milestones: readMilestoneCatalog(state.motor) };
      }
      return cachedCatalog.milestones;
    } catch {
      return [];
    }
  };

  const preferences = async (): Promise<AlertPreferences> => {
    if (cachedPreferences === null) {
      try {
        const raw = await deps.repository.settingOf(await deps.reader(), ALERT_PREFERENCES_KEY);
        cachedPreferences = parseAlertPreferences(raw);
      } catch {
        // Si la base no responde, los avisos siguen con todas sus formas.
        return DEFAULT_ALERT_PREFERENCES;
      }
    }
    return cachedPreferences;
  };

  const memoryOf = async (attentionId: string): Promise<Memory> => {
    const known = memory.get(attentionId);
    if (known !== undefined) {
      return known;
    }
    const source = await deps.reader();
    const [delivered, timer] = await Promise.all([
      deps.repository.deliveredOf(source, attentionId),
      deps.repository.timerOf(source, attentionId),
    ]);
    const loaded: Memory = {
      delivered: [...delivered],
      lastSeenAt: timer?.lastSeenAt ?? null,
      lastWrittenAt: timer?.lastSeenAt ?? null,
      permissionNoticeAt: timer?.permissionNoticeAt ?? null,
      sample: null,
      reopening: true,
    };
    memory.set(attentionId, loaded);
    return loaded;
  };

  // Deja programado en el sistema lo que falta por vencer; nunca lanza (un fallo de notificaciones no
  // detiene la atención). Devuelve si pudo hacerlo.
  const reschedule = async (
    attentionId: string,
    startedAt: number,
    entry: Memory,
  ): Promise<boolean> => {
    try {
      const now = deps.clock.now();
      const entries = upcomingMilestones(
        catalog(),
        elapsedSince(startedAt, now),
        entry.delivered,
      ).map((milestone) => ({
        minute: milestone.minute,
        fireAt: dueInstantOf(startedAt, milestone.minute),
        title: NOTIFICATION_TITLE,
        body: milestoneMessage(milestone),
      }));
      await deps.notifier.schedule(attentionId, entries, await preferences());
      return true;
    } catch {
      return false;
    }
  };

  return {
    catalog,
    preferences,

    savePreferences: async (next) => {
      await deps.unitOfWork.run((tx) =>
        deps.repository.saveSetting(tx, ALERT_PREFERENCES_KEY, serializeAlertPreferences(next)),
      );
      cachedPreferences = next;
      try {
        await deps.notifier.reapply(next);
      } catch {
        // Sin notificaciones del sistema las preferencias igual rigen los avisos dentro de la app.
      }
    },

    start: async (attentionId, startedAt) => {
      const entry = await memoryOf(attentionId);
      let notifications: StartResult['notifications'];
      try {
        notifications = await deps.notifier.permission();
        if (notifications === 'undetermined') {
          notifications = await deps.notifier.requestPermission();
        }
      } catch {
        notifications = 'unavailable';
      }
      if (notifications === 'granted' && !(await reschedule(attentionId, startedAt, entry))) {
        notifications = 'unavailable';
      }
      const showNotificationsNotice =
        notifications !== 'granted' && entry.permissionNoticeAt === null;
      if (showNotificationsNotice) {
        const at = deps.clock.now();
        entry.permissionNoticeAt = at;
        await deps.unitOfWork.run((tx) =>
          deps.repository.markPermissionNotice(tx, attentionId, at),
        );
      }
      return { notifications, showNotificationsNotice };
    },

    check: async (attentionId, startedAt) => {
      const entry = await memoryOf(attentionId);
      const now = deps.clock.now();
      const sample: ClockSample = { wall: now, monotonic: deps.monotonic() };

      // Cambio manual de la hora: en marcha se compara con el reloj monotónico; tras reabrir, con la
      // última vez que se vio la atención (CA-12.11).
      let clockChange: ClockChange | null = null;
      const shift = entry.sample === null ? null : clockShiftBetween(entry.sample, sample);
      if (shift !== null) {
        clockChange = { attentionId, detectedAt: now, shiftMs: shift, source: 'RUNTIME' };
      } else if (entry.reopening) {
        const backward = backwardShiftSince(entry.lastSeenAt, now);
        if (backward !== null) {
          clockChange = { attentionId, detectedAt: now, shiftMs: backward, source: 'REOPEN' };
        }
      }
      const reopening = entry.reopening;
      entry.reopening = false;
      entry.sample = sample;

      // Los hitos ya entregados nunca se tocan, aunque la hora cambie (CA-12.11, CA-12.15).
      const due = dueMilestones(catalog(), elapsedSince(startedAt, now), entry.delivered);
      const alert = alertOf(due, startedAt, now);

      const heartbeat = entry.lastWrittenAt === null || now - entry.lastWrittenAt >= HEARTBEAT_MS;
      if (due.length > 0 || clockChange !== null || heartbeat) {
        const minutes = due.map((milestone) => milestone.minute);
        const change = clockChange;
        await deps.unitOfWork.run(async (tx) => {
          if (minutes.length > 0) {
            await deps.repository.markDelivered(tx, attentionId, minutes, now);
          }
          if (change !== null) {
            await deps.repository.recordClockChange(tx, deps.ids.uuid(), change);
          }
          await deps.repository.touch(tx, attentionId, now);
        });
        entry.delivered = [...entry.delivered, ...minutes];
        entry.lastSeenAt = now;
        entry.lastWrittenAt = now;
      }

      try {
        // Lo que el sistema ya mostró en la bandeja deja de estar: la app lo muestra ahora.
        if (alert !== null && (reopening || !alert.live)) {
          await deps.notifier.dismiss(attentionId);
        }
        // Si la hora se movió, lo programado ya no apunta al instante correcto.
        if (clockChange !== null && (await deps.notifier.permission()) === 'granted') {
          await reschedule(attentionId, startedAt, entry);
        }
      } catch {
        // Un fallo de las notificaciones del sistema no cambia lo que la app muestra.
      }
      return { alert, preferences: await preferences(), clockChange };
    },

    stop: async (attentionId) => {
      memory.delete(attentionId);
      try {
        await deps.notifier.cancel(attentionId);
      } catch {
        // Si no se pudo cancelar, el aviso del sistema que llegue no se muestra dentro de la app.
      }
    },
  };
};
