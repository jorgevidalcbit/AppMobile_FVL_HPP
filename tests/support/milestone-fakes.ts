/**
 * Fakes of the notifier and of the effects of the milestone alerts (HU-12): they record what the
 * app asked of the operating system, so the tests check what was scheduled, cancelled and played
 * without notifications, sound or a phone.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type {
  MilestoneNotifier,
  NotificationPermission,
  ScheduledMilestone,
} from '../../src/features/atencion/application/milestone-ports';
import type { AlertPreferences } from '../../src/features/atencion/domain';
import type { AlertEffects } from '../../src/features/atencion/infrastructure/expo-alert-effects';

// Los métodos son reasignables para que cada prueba simule un fallo del sistema.
export type FakeNotifier = { -readonly [K in keyof MilestoneNotifier]: MilestoneNotifier[K] } & {
  permissionState: NotificationPermission;
  // El permiso que queda tras pedirlo.
  grantedOnRequest: NotificationPermission;
  readonly scheduled: Map<string, readonly ScheduledMilestone[]>;
  readonly scheduleCalls: { attentionId: string; preferences: AlertPreferences }[];
  readonly cancelled: string[];
  readonly dismissed: string[];
  readonly reapplied: AlertPreferences[];
  readonly requests: number[];
  failing: boolean;
};

export const createFakeNotifier = (
  permission: NotificationPermission = 'granted',
): FakeNotifier => {
  const fake: FakeNotifier = {
    permissionState: permission,
    grantedOnRequest: 'granted',
    scheduled: new Map(),
    scheduleCalls: [],
    cancelled: [],
    dismissed: [],
    reapplied: [],
    requests: [],
    failing: false,
    permission: async () => {
      if (fake.failing) {
        throw new Error('notifications unavailable');
      }
      return fake.permissionState;
    },
    requestPermission: async () => {
      fake.requests.push(fake.requests.length + 1);
      fake.permissionState = fake.grantedOnRequest;
      return fake.permissionState;
    },
    schedule: async (attentionId, entries, preferences) => {
      if (fake.failing) {
        throw new Error('notifications unavailable');
      }
      fake.scheduled.set(attentionId, entries);
      fake.scheduleCalls.push({ attentionId, preferences });
    },
    cancel: async (attentionId) => {
      fake.cancelled.push(attentionId);
      fake.scheduled.delete(attentionId);
    },
    dismiss: async (attentionId) => {
      fake.dismissed.push(attentionId);
    },
    reapply: async (preferences) => {
      fake.reapplied.push(preferences);
    },
  };
  return fake;
};

export type FakeEffects = AlertEffects & { vibrations: number; sounds: number };

export const createFakeEffects = (): FakeEffects => {
  const fake: FakeEffects = {
    vibrations: 0,
    sounds: 0,
    vibrate: () => {
      fake.vibrations += 1;
    },
    playSound: async () => {
      fake.sounds += 1;
    },
  };
  return fake;
};
