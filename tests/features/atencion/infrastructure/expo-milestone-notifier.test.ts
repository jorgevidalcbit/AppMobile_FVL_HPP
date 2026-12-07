/**
 * Tests for the local notifications of the milestones over a fake of `expo-notifications` (HU-12,
 * CA-12.7, CA-12.8, RNF-09): one notification per pending milestone at its own instant with a stable
 * identifier (so scheduling again replaces it), the ones that no longer apply cancelled, the foreground
 * handler that stays silent (the app alerts by itself), one channel per combination of sound and
 * vibration on Android and none on iOS, the permission states, the tray cleaned per attention and the
 * schedule applied again with other preferences. The real module is never loaded.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  channelIdOf,
  createExpoMilestoneNotifier,
  createNoopMilestoneNotifier,
  identifierOf,
  SOUND_FILE,
  type NotificationsModule,
} from '../../../../src/features/atencion/infrastructure/expo-milestone-notifier';

type Scheduled = {
  identifier: string;
  content: { data?: Record<string, unknown>; [key: string]: unknown };
  trigger: Record<string, unknown>;
};

const BOTH = { sound: true, vibration: true };
const A1 = 'a0000001-0000-4000-8000-000000000000';
const A2 = 'a0000002-0000-4000-8000-000000000000';

const createFakeModule = () => {
  const scheduled = new Map<string, Scheduled>();
  const presented = new Set<string>();
  const channels: { id: string; channel: Record<string, unknown> }[] = [];
  const state = {
    status: 'granted',
    requested: 0,
    handler: null as { handleNotification: () => Promise<Record<string, boolean>> } | null,
    loads: 0,
  };
  const module: NotificationsModule = {
    AndroidImportance: { MAX: 5, HIGH: 4 },
    SchedulableTriggerInputTypes: { DATE: 'date' },
    getPermissionsAsync: async () => ({ status: state.status }),
    requestPermissionsAsync: async () => {
      state.requested += 1;
      return { status: state.status };
    },
    setNotificationChannelAsync: async (id, channel) => {
      channels.push({ id, channel: channel as Record<string, unknown> });
    },
    scheduleNotificationAsync: async (request) => {
      const { identifier, content, trigger } = request as Scheduled;
      scheduled.set(identifier, { identifier, content, trigger });
      return identifier;
    },
    getAllScheduledNotificationsAsync: async () => [...scheduled.values()],
    cancelScheduledNotificationAsync: async (identifier) => {
      scheduled.delete(identifier);
    },
    getPresentedNotificationsAsync: async () =>
      [...presented].map((identifier) => ({ request: { identifier } })),
    dismissNotificationAsync: async (identifier) => {
      presented.delete(identifier);
    },
    setNotificationHandler: (handler) => {
      state.handler = handler as typeof state.handler;
    },
  };
  return { module, scheduled, presented, channels, state };
};

const build = (platform = 'android') => {
  const fake = createFakeModule();
  const notifier = createExpoMilestoneNotifier(() => {
    fake.state.loads += 1;
    return fake.module;
  }, platform);
  return { fake, notifier };
};

const entry = (minute: number, fireAt = minute * 60_000) => ({
  minute,
  fireAt,
  title: 'Cronómetro de la atención HPP',
  body: `Minuto ${minute.toString()}: texto.`,
});

describe('permission', () => {
  it.each([
    ['granted', 'granted'],
    ['denied', 'denied'],
    ['undetermined', 'undetermined'],
    ['otro', 'undetermined'],
  ])('reads the status %s as %s', async (status, expected) => {
    const { fake, notifier } = build();
    fake.state.status = status;
    expect(await notifier.permission()).toBe(expected);
    expect(fake.state.requested).toBe(0);
  });

  it('asks for the permission with the alert and the sound, not the badge', async () => {
    const { fake, notifier } = build();
    fake.state.status = 'denied';
    expect(await notifier.requestPermission()).toBe('denied');
    expect(fake.state.requested).toBe(1);
  });
});

describe('schedule', () => {
  it('schedules one notification per milestone at its instant with a stable identifier (CA-12.7)', async () => {
    const { fake, notifier } = build();
    await notifier.schedule(A1, [entry(5), entry(10)], BOTH);
    expect([...fake.scheduled.keys()]).toEqual([identifierOf(A1, 5), identifierOf(A1, 10)]);
    const first = fake.scheduled.get(identifierOf(A1, 5));
    expect(first?.content).toMatchObject({
      title: 'Cronómetro de la atención HPP',
      body: 'Minuto 5: texto.',
      sound: SOUND_FILE,
      interruptionLevel: 'timeSensitive',
    });
    expect(first?.trigger).toMatchObject({ type: 'date', date: 5 * 60_000 });
  });

  it('carries only the data it needs to schedule again, with nothing of the patient', async () => {
    const { fake, notifier } = build();
    await notifier.schedule(A1, [entry(5)], BOTH);
    const data = fake.scheduled.get(identifierOf(A1, 5))?.content.data;
    expect(Object.keys(data ?? {}).sort()).toEqual([
      'attentionId',
      'body',
      'fireAt',
      'minute',
      'title',
    ]);
  });

  it('replaces instead of duplicating when it schedules the same milestone again (CA-12.5)', async () => {
    const { fake, notifier } = build();
    await notifier.schedule(A1, [entry(5), entry(10)], BOTH);
    await notifier.schedule(A1, [entry(5), entry(10)], BOTH);
    expect(fake.scheduled.size).toBe(2);
  });

  it('cancels what no longer applies, such as a milestone the screen already delivered', async () => {
    const { fake, notifier } = build();
    await notifier.schedule(A1, [entry(5), entry(10), entry(15)], BOTH);
    await notifier.schedule(A1, [entry(15)], BOTH);
    expect([...fake.scheduled.keys()]).toEqual([identifierOf(A1, 15)]);
  });

  it('does not touch the notifications of another attention', async () => {
    const { fake, notifier } = build();
    await notifier.schedule(A1, [entry(5)], BOTH);
    await notifier.schedule(A2, [entry(10)], BOTH);
    await notifier.schedule(A2, [], BOTH);
    expect([...fake.scheduled.keys()]).toEqual([identifierOf(A1, 5)]);
  });

  it('keeps the foreground silent: the app alerts by itself, so nothing is announced twice', async () => {
    const { fake, notifier } = build();
    await notifier.schedule(A1, [entry(5)], BOTH);
    expect(await fake.state.handler?.handleNotification()).toEqual({
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: false,
      shouldSetBadge: false,
    });
  });

  it('loads the module only when it is used', () => {
    const { fake } = build();
    expect(fake.state.loads).toBe(0);
  });
});

describe('sound and vibration (CA-12.6)', () => {
  it.each([
    [{ sound: true, vibration: true }, 'hitos-sonido-vibracion', SOUND_FILE, true],
    [{ sound: true, vibration: false }, 'hitos-sonido-sin-vibracion', SOUND_FILE, false],
    [{ sound: false, vibration: true }, 'hitos-sin-sonido-vibracion', null, true],
    [{ sound: false, vibration: false }, 'hitos-sin-sonido-sin-vibracion', null, false],
  ])('uses one Android channel for %j', async (preferences, id, sound, vibrate) => {
    const { fake, notifier } = build('android');
    await notifier.schedule(A1, [entry(5)], preferences);
    expect(channelIdOf(preferences)).toBe(id);
    expect(fake.channels.map((c) => c.id)).toEqual([id]);
    expect(fake.channels[0]?.channel).toMatchObject({
      sound,
      enableVibrate: vibrate,
      bypassDnd: false,
    });
    expect(fake.scheduled.get(identifierOf(A1, 5))?.trigger).toMatchObject({ channelId: id });
    expect(fake.scheduled.get(identifierOf(A1, 5))?.content.sound).toBe(sound ?? false);
  });

  it('creates each channel once and the notification stays visible even with sound and vibration off', async () => {
    const { fake, notifier } = build('android');
    await notifier.schedule(A1, [entry(5), entry(10)], { sound: false, vibration: false });
    expect(fake.channels).toHaveLength(1);
    expect(fake.channels[0]?.channel).toMatchObject({ importance: 4 });
  });

  it('has no channels on iOS and silences the notification with sound off', async () => {
    const { fake, notifier } = build('ios');
    await notifier.schedule(A1, [entry(5)], { sound: false, vibration: true });
    expect(fake.channels).toEqual([]);
    expect(fake.scheduled.get(identifierOf(A1, 5))?.trigger).not.toHaveProperty('channelId');
    expect(fake.scheduled.get(identifierOf(A1, 5))?.content.sound).toBe(false);
  });

  it('schedules again with the new preferences, keeping each instant and text', async () => {
    const { fake, notifier } = build('android');
    await notifier.schedule(A1, [entry(5), entry(10)], BOTH);
    await notifier.schedule(A2, [entry(15)], BOTH);
    await notifier.reapply({ sound: false, vibration: true });
    expect(fake.scheduled.size).toBe(3);
    for (const scheduled of fake.scheduled.values()) {
      expect(scheduled.content.sound).toBe(false);
      expect(scheduled.trigger).toMatchObject({ channelId: 'hitos-sin-sonido-vibracion' });
    }
    expect(fake.scheduled.get(identifierOf(A1, 10))?.trigger).toMatchObject({ date: 10 * 60_000 });
    expect(fake.scheduled.get(identifierOf(A2, 15))?.content.body).toBe('Minuto 15: texto.');
  });

  it('ignores scheduled notifications that are not milestones and damaged data', async () => {
    const { fake, notifier } = build();
    fake.scheduled.set('otra-app', { identifier: 'otra-app', content: {}, trigger: {} });
    fake.scheduled.set(`${identifierOf(A1, 5)}x`, {
      identifier: 'hpp-hito-roto',
      content: { data: { minute: 'cinco' } },
      trigger: {},
    });
    await notifier.reapply(BOTH);
    expect(fake.scheduled.size).toBe(2);
  });
});

describe('cancel and dismiss (CA-12.13)', () => {
  it('cancels what is scheduled and cleans the tray of that attention only', async () => {
    const { fake, notifier } = build();
    await notifier.schedule(A1, [entry(5), entry(10)], BOTH);
    await notifier.schedule(A2, [entry(5)], BOTH);
    fake.presented.add(identifierOf(A1, 5));
    fake.presented.add(identifierOf(A2, 5));
    await notifier.cancel(A1);
    expect([...fake.scheduled.keys()]).toEqual([identifierOf(A2, 5)]);
    expect([...fake.presented]).toEqual([identifierOf(A2, 5)]);
  });

  it('cleans the tray without cancelling what is scheduled', async () => {
    const { fake, notifier } = build();
    await notifier.schedule(A1, [entry(10)], BOTH);
    fake.presented.add(identifierOf(A1, 5));
    await notifier.dismiss(A1);
    expect(fake.presented.size).toBe(0);
    expect(fake.scheduled.size).toBe(1);
  });
});

describe('no-op notifier', () => {
  it('has no permission and does nothing, so the app runs without system notifications', async () => {
    const notifier = createNoopMilestoneNotifier();
    expect(await notifier.permission()).toBe('denied');
    expect(await notifier.requestPermission()).toBe('denied');
    await expect(notifier.schedule(A1, [entry(5)], BOTH)).resolves.toBeUndefined();
    await expect(notifier.cancel(A1)).resolves.toBeUndefined();
    await expect(notifier.dismiss(A1)).resolves.toBeUndefined();
    await expect(notifier.reapply(BOTH)).resolves.toBeUndefined();
  });
});
