/**
 * Local notifications of the milestones over `expo-notifications` (HU-12, RNF-09). Each milestone of
 * an attention that is still to come is scheduled as a notification at its own instant, so the
 * operating system delivers it with the screen locked or the app in the background, with no
 * network (CA-12.7). The identifier of each one is `hpp-hito-<attention>-<minute>`: scheduling
 * again replaces it, so the result is the same however many times it is called (CA-12.2).
 *
 * With the app in the foreground the notification is not shown by the system (the notice inside the
 * app, the sound and the vibration do it, CA-12.8), so nothing is announced twice. On Android the
 * sound and the vibration belong to the channel, which cannot change once created: there is one
 * channel for each combination of the two preferences (D12-06). On iOS the vibration follows the
 * sound of the notification and cannot be separated from it.
 *
 * The module is loaded the first time it is used, so the app and its tests open without it.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { Platform } from 'react-native';

import type { AlertPreferences } from '../domain';
import type {
  MilestoneNotifier,
  NotificationPermission,
  ScheduledMilestone,
} from '../application/milestone-ports';

const IDENTIFIER_PREFIX = 'hpp-hito-';
export const SOUND_FILE = 'milestone.wav';
const VIBRATION_PATTERN = [0, 500, 200, 500, 200, 500];

type ScheduledRequest = {
  readonly identifier: string;
  readonly content: { readonly data?: Readonly<Record<string, unknown>> };
};

// Lo que se usa de `expo-notifications`: se declara aquí para no depender de sus tipos al compilar.
export type NotificationsModule = {
  readonly AndroidImportance: { readonly MAX: number; readonly HIGH: number };
  readonly SchedulableTriggerInputTypes: { readonly DATE: string };
  readonly getPermissionsAsync: () => Promise<{ readonly status: string }>;
  readonly requestPermissionsAsync: (request?: object) => Promise<{ readonly status: string }>;
  readonly setNotificationChannelAsync: (id: string, channel: object) => Promise<unknown>;
  readonly scheduleNotificationAsync: (request: object) => Promise<string>;
  readonly getAllScheduledNotificationsAsync: () => Promise<readonly ScheduledRequest[]>;
  readonly cancelScheduledNotificationAsync: (identifier: string) => Promise<void>;
  readonly getPresentedNotificationsAsync: () => Promise<
    readonly { readonly request: { readonly identifier: string } }[]
  >;
  readonly dismissNotificationAsync: (identifier: string) => Promise<void>;
  readonly setNotificationHandler: (handler: object | null) => void;
};

export const loadExpoNotifications = (): NotificationsModule =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('expo-notifications') as NotificationsModule;

export const identifierOf = (attentionId: string, minute: number): string =>
  `${IDENTIFIER_PREFIX}${attentionId}-${minute}`;

const belongsTo = (identifier: string, attentionId: string): boolean =>
  identifier.startsWith(`${IDENTIFIER_PREFIX}${attentionId}-`);

export const channelIdOf = (preferences: AlertPreferences): string =>
  `hitos-${preferences.sound ? 'sonido' : 'sin-sonido'}-${preferences.vibration ? 'vibracion' : 'sin-vibracion'}`;

const permissionOf = (status: string): NotificationPermission =>
  status === 'granted' || status === 'denied' ? status : 'undetermined';

export const createExpoMilestoneNotifier = (
  load: () => NotificationsModule = loadExpoNotifications,
  platform: string = Platform.OS,
): MilestoneNotifier => {
  let handlerSet = false;
  const channels = new Set<string>();

  const notifications = (): NotificationsModule => {
    const module = load();
    if (!handlerSet) {
      // En primer plano la app avisa por sí misma (aviso en pantalla, sonido y vibración).
      module.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: false,
          shouldShowList: false,
          shouldPlaySound: false,
          shouldSetBadge: false,
        }),
      });
      handlerSet = true;
    }
    return module;
  };

  const ensureChannel = async (
    module: NotificationsModule,
    preferences: AlertPreferences,
  ): Promise<string | undefined> => {
    if (platform !== 'android') {
      return undefined;
    }
    const id = channelIdOf(preferences);
    if (!channels.has(id)) {
      await module.setNotificationChannelAsync(id, {
        name: 'Hitos del cronómetro',
        description: 'Avisos de los minutos 5, 10, 15, 20 y 30 de la atención',
        importance:
          preferences.sound || preferences.vibration
            ? module.AndroidImportance.MAX
            : module.AndroidImportance.HIGH,
        sound: preferences.sound ? SOUND_FILE : null,
        enableVibrate: preferences.vibration,
        vibrationPattern: preferences.vibration ? VIBRATION_PATTERN : undefined,
        lockscreenVisibility: 1,
        bypassDnd: false,
      });
      channels.add(id);
    }
    return id;
  };

  const scheduleOne = async (
    module: NotificationsModule,
    attentionId: string,
    entry: ScheduledMilestone,
    preferences: AlertPreferences,
  ): Promise<void> => {
    const channelId = await ensureChannel(module, preferences);
    await module.scheduleNotificationAsync({
      identifier: identifierOf(attentionId, entry.minute),
      content: {
        title: entry.title,
        body: entry.body,
        sound: preferences.sound ? SOUND_FILE : false,
        interruptionLevel: 'timeSensitive',
        priority: 'max',
        data: {
          attentionId,
          minute: entry.minute,
          fireAt: entry.fireAt,
          title: entry.title,
          body: entry.body,
        },
      },
      trigger: {
        type: module.SchedulableTriggerInputTypes.DATE,
        date: entry.fireAt,
        ...(channelId === undefined ? {} : { channelId }),
      },
    });
  };

  const scheduledOf = async (
    module: NotificationsModule,
    attentionId?: string,
  ): Promise<readonly ScheduledRequest[]> =>
    (await module.getAllScheduledNotificationsAsync()).filter((request) =>
      attentionId === undefined
        ? request.identifier.startsWith(IDENTIFIER_PREFIX)
        : belongsTo(request.identifier, attentionId),
    );

  const dismissOf = async (module: NotificationsModule, attentionId: string): Promise<void> => {
    const presented = await module.getPresentedNotificationsAsync();
    await Promise.all(
      presented
        .filter((item) => belongsTo(item.request.identifier, attentionId))
        .map((item) => module.dismissNotificationAsync(item.request.identifier)),
    );
  };

  return {
    permission: async () => permissionOf((await notifications().getPermissionsAsync()).status),

    requestPermission: async () =>
      permissionOf(
        (
          await notifications().requestPermissionsAsync({
            ios: { allowAlert: true, allowSound: true, allowBadge: false },
          })
        ).status,
      ),

    schedule: async (attentionId, entries, preferences) => {
      const module = notifications();
      const wanted = new Set(entries.map((entry) => identifierOf(attentionId, entry.minute)));
      // Lo programado que ya no corresponde (un hito entregado en pantalla) se cancela.
      for (const request of await scheduledOf(module, attentionId)) {
        if (!wanted.has(request.identifier)) {
          await module.cancelScheduledNotificationAsync(request.identifier);
        }
      }
      for (const entry of entries) {
        await scheduleOne(module, attentionId, entry, preferences);
      }
    },

    cancel: async (attentionId) => {
      const module = notifications();
      for (const request of await scheduledOf(module, attentionId)) {
        await module.cancelScheduledNotificationAsync(request.identifier);
      }
      await dismissOf(module, attentionId);
    },

    dismiss: async (attentionId) => dismissOf(notifications(), attentionId),

    reapply: async (preferences) => {
      const module = notifications();
      for (const request of await scheduledOf(module)) {
        const data = request.content.data;
        const attentionId = data?.attentionId;
        const minute = data?.minute;
        const fireAt = data?.fireAt;
        const title = data?.title;
        const body = data?.body;
        if (
          typeof attentionId === 'string' &&
          typeof minute === 'number' &&
          typeof fireAt === 'number' &&
          typeof title === 'string' &&
          typeof body === 'string'
        ) {
          await scheduleOne(module, attentionId, { minute, fireAt, title, body }, preferences);
        }
      }
    },
  };
};

// Sin notificaciones del sistema (pruebas, o un dispositivo que no las tiene): nada se programa.
export const createNoopMilestoneNotifier = (): MilestoneNotifier => ({
  permission: async () => 'denied',
  requestPermission: async () => 'denied',
  schedule: async () => undefined,
  cancel: async () => undefined,
  dismiss: async () => undefined,
  reapply: async () => undefined,
});
