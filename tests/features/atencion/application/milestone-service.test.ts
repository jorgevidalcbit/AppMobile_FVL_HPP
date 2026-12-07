/**
 * Tests for the milestone alerts service (HU-12) over the SQLite double with the real schema and a
 * fake notifier: no alert at 04:59 and one at 05:00 (CA-12.3), each milestone once (CA-12.5, CA-12.15),
 * the same after a restart (CA-12.10), the last due milestone when the app was away (CA-12.5), the
 * notification permission asked once and its denial noticed once (CA-12.8), a manual change of the
 * clock recorded without touching what was delivered (CA-12.11), the notifications cancelled when the
 * attention stops (CA-12.13) and a notifier that fails without stopping the attention. All the data are
 * fictional.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  ALERT_PREFERENCES_KEY,
  createMilestoneService,
  HEARTBEAT_MS,
  NOTIFICATION_TITLE,
  type MilestoneService,
} from '../../../../src/features/atencion/application/milestone-service';
import { DEFAULT_ALERT_PREFERENCES, MS_PER_MINUTE } from '../../../../src/features/atencion/domain';
import { createSqliteMilestoneRepository } from '../../../../src/features/atencion/infrastructure/sqlite-milestone-repository';
import { READY, UNAVAILABLE } from '../../../support/clinical-flow-setup';
import { recordsFor, setupAttentionStore } from '../../../support/attention-fixtures';
import { createFakeNotifier, type FakeNotifier } from '../../../support/milestone-fakes';

const START = Date.UTC(2026, 11, 4, 3, 30);
const minutes = (n: number, seconds = 0): number => START + n * MS_PER_MINUTE + seconds * 1000;

type Setup = Awaited<ReturnType<typeof setup>>;

const setup = async (
  options: { permission?: FakeNotifier['permissionState']; motor?: typeof READY } = {},
) => {
  const store = setupAttentionStore();
  const records = recordsFor({ n: 1 });
  await store.save(records);
  const attentionId = records.attention.attentionId;
  const time = { now: START, mono: 0 };
  const notifier = createFakeNotifier(options.permission ?? 'granted');
  let counter = 0;
  const build = (): MilestoneService =>
    createMilestoneService({
      unitOfWork: store.services.unitOfWork,
      repository: createSqliteMilestoneRepository(),
      reader: store.services.reader,
      clock: { now: () => time.now, offsetMinutes: () => -300 },
      ids: { uuid: () => `change-${(counter += 1).toString()}` },
      motor: () => options.motor ?? READY,
      notifier,
      monotonic: () => time.mono,
    });
  // El reloj y el monotónico avanzan juntos, como en un teléfono sin cambios de hora.
  const advanceTo = (instant: number): void => {
    time.mono += instant - time.now;
    time.now = instant;
  };
  return { store, attentionId, time, notifier, build, advanceTo, service: build() };
};

const rowsOf = async <R>(s: Setup, sql: string, params: readonly (string | number)[] = []) =>
  (await s.store.services.reader()).query<R>(sql, params);

describe('check · when a milestone is due (CA-12.3, CA-12.4)', () => {
  it.each([
    [5, 'Minuto 5: diagnóstico.'],
    [10, 'Minuto 10: manejo con medicamentos.'],
    [15, 'Minuto 15: traje antichoque no neumático.'],
    [20, 'Minuto 20: balón.'],
    [30, 'Minuto 30: decisión de cirugía.'],
  ])('shows nothing one second before minute %i and the alert at the minute', async (minute) => {
    const s = await setup();
    // Los hitos anteriores ya se entregaron en su momento.
    for (const previous of [5, 10, 15, 20, 30].filter((m) => m < minute)) {
      s.advanceTo(minutes(previous));
      expect((await s.service.check(s.attentionId, START)).alert?.milestone.minute).toBe(previous);
    }
    s.advanceTo(minutes(minute - 1, 59));
    expect((await s.service.check(s.attentionId, START)).alert).toBeNull();
    s.advanceTo(minutes(minute));
    const result = await s.service.check(s.attentionId, START);
    expect(result.alert?.milestone.minute).toBe(minute);
    expect(result.alert?.live).toBe(true);
    expect(result.alert?.skipped).toEqual([]);
  });

  it('has no alert at the start', async () => {
    const s = await setup();
    expect((await s.service.check(s.attentionId, START)).alert).toBeNull();
  });

  it('reads the catalog from the rules and is empty when the rules are not available', async () => {
    const ready = await setup();
    expect(ready.service.catalog().map((m) => m.minute)).toEqual([5, 10, 15, 20, 30]);
    const broken = await setup({ motor: UNAVAILABLE });
    expect(broken.service.catalog()).toEqual([]);
    broken.advanceTo(minutes(31));
    expect((await broken.service.check(broken.attentionId, START)).alert).toBeNull();
  });
});

describe('check · each milestone once (CA-12.5, CA-12.15)', () => {
  it('does not repeat a milestone that was delivered', async () => {
    const s = await setup();
    s.advanceTo(minutes(5));
    expect((await s.service.check(s.attentionId, START)).alert?.milestone.minute).toBe(5);
    s.advanceTo(minutes(5, 1));
    expect((await s.service.check(s.attentionId, START)).alert).toBeNull();
    s.advanceTo(minutes(9, 59));
    expect((await s.service.check(s.attentionId, START)).alert).toBeNull();
    s.advanceTo(minutes(10));
    expect((await s.service.check(s.attentionId, START)).alert?.milestone.minute).toBe(10);
  });

  it('stores each delivered milestone once with the instant of its first delivery', async () => {
    const s = await setup();
    s.advanceTo(minutes(5));
    await s.service.check(s.attentionId, START);
    s.advanceTo(minutes(7));
    await s.service.check(s.attentionId, START);
    expect(
      await rowsOf<{ minute: number; delivered_at: number }>(
        s,
        'SELECT minute, delivered_at FROM attention_milestone WHERE attention_id = ?',
        [s.attentionId],
      ),
    ).toEqual([{ minute: 5, delivered_at: minutes(5) }]);
  });

  it('does not repeat anything after the app restarts, with the delivered ones read from the database (CA-12.10)', async () => {
    const s = await setup();
    s.advanceTo(minutes(10, 3));
    const first = await s.service.check(s.attentionId, START);
    expect(first.alert?.milestone.minute).toBe(10);
    expect(first.alert?.skipped.map((m) => m.minute)).toEqual([5]);

    const restarted = s.build();
    s.advanceTo(minutes(12));
    expect((await restarted.check(s.attentionId, START)).alert).toBeNull();
    s.advanceTo(minutes(15));
    expect((await restarted.check(s.attentionId, START)).alert?.milestone.minute).toBe(15);
  });

  it('shows only the last due milestone when the app was away, without sound (CA-12.5)', async () => {
    const s = await setup();
    s.advanceTo(minutes(21));
    const result = await s.service.check(s.attentionId, START);
    expect(result.alert?.milestone.minute).toBe(20);
    expect(result.alert?.skipped.map((m) => m.minute)).toEqual([5, 10, 15]);
    expect(result.alert?.live).toBe(false);
    // Lo que el sistema ya mostró en la bandeja se quita: la app lo muestra ahora.
    expect(s.notifier.dismissed).toContain(s.attentionId);
    // Y ninguno de los cuatro vuelve a aparecer.
    s.advanceTo(minutes(22));
    expect((await s.service.check(s.attentionId, START)).alert).toBeNull();
  });

  it('keeps the clock of two attentions apart', async () => {
    const s = await setup();
    const other = recordsFor({ n: 2 });
    await s.store.save(other);
    s.advanceTo(minutes(5));
    await s.service.check(s.attentionId, START);
    expect(
      (await s.service.check(other.attention.attentionId, START)).alert?.milestone.minute,
    ).toBe(5);
  });
});

describe('start · local notifications (CA-12.7, CA-12.8)', () => {
  it('schedules what is still to come, each at its instant, with the text of MSG-14', async () => {
    const s = await setup();
    const result = await s.service.start(s.attentionId, START);
    expect(result).toEqual({ notifications: 'granted', showNotificationsNotice: false });
    const entries = s.notifier.scheduled.get(s.attentionId) ?? [];
    expect(entries.map((e) => [e.minute, e.fireAt, e.body])).toEqual([
      [5, minutes(5), 'Minuto 5: diagnóstico.'],
      [10, minutes(10), 'Minuto 10: manejo con medicamentos.'],
      [15, minutes(15), 'Minuto 15: traje antichoque no neumático.'],
      [20, minutes(20), 'Minuto 20: balón.'],
      [30, minutes(30), 'Minuto 30: decisión de cirugía.'],
    ]);
    expect(entries.every((e) => e.title === NOTIFICATION_TITLE)).toBe(true);
    // Sin ningún dato de la paciente: el título es genérico y el texto es el del hito.
    expect(JSON.stringify(entries)).not.toMatch(/paciente|nombre|documento/i);
  });

  it('schedules only what is left after a restart in the middle of the attention (CA-12.10)', async () => {
    const s = await setup();
    s.advanceTo(minutes(12));
    await s.service.check(s.attentionId, START);
    await s.build().start(s.attentionId, START);
    expect((s.notifier.scheduled.get(s.attentionId) ?? []).map((e) => e.minute)).toEqual([
      15, 20, 30,
    ]);
  });

  it('gives the same result when called again, without a second stopwatch (CA-12.2)', async () => {
    const s = await setup();
    await s.service.start(s.attentionId, START);
    const first = s.notifier.scheduled.get(s.attentionId);
    await s.service.start(s.attentionId, START);
    expect(s.notifier.scheduled.get(s.attentionId)).toEqual(first);
  });

  it('asks for the permission when it was not decided yet', async () => {
    const s = await setup({ permission: 'undetermined' });
    const result = await s.service.start(s.attentionId, START);
    expect(s.notifier.requests).toHaveLength(1);
    expect(result.notifications).toBe('granted');
  });

  it('notices a denied permission once, keeps the rest working and does not block (CA-12.8)', async () => {
    const s = await setup({ permission: 'denied' });
    expect(await s.service.start(s.attentionId, START)).toEqual({
      notifications: 'denied',
      showNotificationsNotice: true,
    });
    expect(s.notifier.scheduled.has(s.attentionId)).toBe(false);
    // La segunda vez, y también tras reiniciar la app, ya no se avisa.
    expect((await s.service.start(s.attentionId, START)).showNotificationsNotice).toBe(false);
    expect((await s.build().start(s.attentionId, START)).showNotificationsNotice).toBe(false);
    // Y los avisos de pantalla siguen funcionando.
    s.advanceTo(minutes(5));
    expect((await s.service.check(s.attentionId, START)).alert?.milestone.minute).toBe(5);
  });

  it('treats a notifier that fails as unavailable and still notices it once', async () => {
    const s = await setup();
    s.notifier.failing = true;
    const result = await s.service.start(s.attentionId, START);
    expect(result).toEqual({ notifications: 'unavailable', showNotificationsNotice: true });
    s.advanceTo(minutes(5));
    expect((await s.service.check(s.attentionId, START)).alert?.milestone.minute).toBe(5);
  });
});

describe('stop (CA-12.13)', () => {
  it('cancels the notifications of the attention', async () => {
    const s = await setup();
    await s.service.start(s.attentionId, START);
    await s.service.stop(s.attentionId);
    expect(s.notifier.cancelled).toEqual([s.attentionId]);
    expect(s.notifier.scheduled.has(s.attentionId)).toBe(false);
  });

  it('does not fail if the system cannot cancel', async () => {
    const s = await setup();
    s.notifier.cancel = async () => {
      throw new Error('boom');
    };
    await expect(s.service.stop(s.attentionId)).resolves.toBeUndefined();
  });
});

describe('check · manual change of the device clock (CA-12.11)', () => {
  const changes = (s: Setup) =>
    rowsOf<{ shift_ms: number; source: string; detected_at: number }>(
      s,
      'SELECT shift_ms, source, detected_at FROM attention_clock_change WHERE attention_id = ? ORDER BY detected_at',
      [s.attentionId],
    );

  it('records a clock set forward while the app runs and keeps what was delivered', async () => {
    const s = await setup();
    s.advanceTo(minutes(5));
    await s.service.check(s.attentionId, START);
    // Alguien adelanta 6 minutos la hora del teléfono; el reloj monotónico no se entera.
    s.time.now += 6 * MS_PER_MINUTE;
    const result = await s.service.check(s.attentionId, START);
    expect(result.clockChange).toMatchObject({ source: 'RUNTIME', shiftMs: 6 * MS_PER_MINUTE });
    expect(await changes(s)).toEqual([
      { shift_ms: 6 * MS_PER_MINUTE, source: 'RUNTIME', detected_at: s.time.now },
    ]);
    // El 5 ya estaba entregado: no cambia ni se repite; el 10 se muestra, tarde, sin sonido.
    expect(result.alert?.milestone.minute).toBe(10);
    expect(result.alert?.live).toBe(false);
    const delivered = await rowsOf<{ minute: number }>(
      s,
      'SELECT minute FROM attention_milestone WHERE attention_id = ? ORDER BY minute',
      [s.attentionId],
    );
    expect(delivered.map((r) => r.minute)).toEqual([5, 10]);
  });

  it('never delivers a milestone again if the clock goes back', async () => {
    const s = await setup();
    s.advanceTo(minutes(10, 1));
    await s.service.check(s.attentionId, START);
    s.time.now -= 8 * MS_PER_MINUTE;
    const back = await s.service.check(s.attentionId, START);
    expect(back.clockChange).toMatchObject({ source: 'RUNTIME', shiftMs: -8 * MS_PER_MINUTE });
    expect(back.alert).toBeNull();
    // Al volver a llegar a esos minutos, nada se repite.
    s.advanceTo(minutes(10, 30));
    expect((await s.service.check(s.attentionId, START)).alert).toBeNull();
  });

  it('records a clock found before the last instant seen after a restart', async () => {
    const s = await setup();
    s.advanceTo(minutes(8));
    await s.service.check(s.attentionId, START);
    // Se cierra la app, alguien atrasa la hora 3 minutos y se reabre.
    s.time.now -= 3 * MS_PER_MINUTE;
    const reopened = await s.build().check(s.attentionId, START);
    expect(reopened.clockChange).toMatchObject({ source: 'REOPEN', shiftMs: -3 * MS_PER_MINUTE });
    expect((await changes(s)).map((c) => c.source)).toEqual(['REOPEN']);
    // Y una vez registrado no se vuelve a registrar.
    s.advanceTo(s.time.now + 1_000);
    expect((await s.build().check(s.attentionId, START)).clockChange).toBeNull();
  });

  it('does not report a normal restart or a small automatic adjustment', async () => {
    const s = await setup();
    s.advanceTo(minutes(2));
    await s.service.check(s.attentionId, START);
    s.advanceTo(minutes(3));
    expect((await s.build().check(s.attentionId, START)).clockChange).toBeNull();
    s.time.now += 2_000;
    expect((await s.service.check(s.attentionId, START)).clockChange).toBeNull();
    expect(await changes(s)).toEqual([]);
  });

  it('schedules the notifications again after a change, with the instants of the rules', async () => {
    const s = await setup();
    await s.service.start(s.attentionId, START);
    await s.service.check(s.attentionId, START);
    const before = s.notifier.scheduleCalls.length;
    s.time.now += 2 * MS_PER_MINUTE;
    await s.service.check(s.attentionId, START);
    expect(s.notifier.scheduleCalls.length).toBe(before + 1);
  });
});

describe('check · what is kept about the attention', () => {
  it('writes when the attention was last seen at most every 30 seconds', async () => {
    const s = await setup();
    const seen = () =>
      rowsOf<{ last_seen_at: number }>(
        s,
        'SELECT last_seen_at FROM attention_timer WHERE attention_id = ?',
        [s.attentionId],
      );
    await s.service.check(s.attentionId, START);
    expect((await seen())[0]?.last_seen_at).toBe(START);
    s.advanceTo(START + 10_000);
    await s.service.check(s.attentionId, START);
    expect((await seen())[0]?.last_seen_at).toBe(START);
    s.advanceTo(START + HEARTBEAT_MS);
    await s.service.check(s.attentionId, START);
    expect((await seen())[0]?.last_seen_at).toBe(START + HEARTBEAT_MS);
  });

  it('keeps working if the notifier fails when it cleans the tray', async () => {
    const s = await setup();
    s.notifier.dismiss = async () => {
      throw new Error('boom');
    };
    s.advanceTo(minutes(21));
    expect((await s.service.check(s.attentionId, START)).alert?.milestone.minute).toBe(20);
  });
});

describe('preferences (CA-12.6)', () => {
  it('start with both forms on and survive a restart', async () => {
    const s = await setup();
    expect(await s.service.preferences()).toEqual(DEFAULT_ALERT_PREFERENCES);
    await s.service.savePreferences({ sound: false, vibration: true });
    expect(await s.service.preferences()).toEqual({ sound: false, vibration: true });
    expect(await s.build().preferences()).toEqual({ sound: false, vibration: true });
  });

  it('are given with every check so the screen plays only the forms that are on', async () => {
    const s = await setup();
    await s.service.savePreferences({ sound: true, vibration: false });
    s.advanceTo(minutes(5));
    expect((await s.service.check(s.attentionId, START)).preferences).toEqual({
      sound: true,
      vibration: false,
    });
  });

  it('are applied to the notifications already scheduled', async () => {
    const s = await setup();
    await s.service.savePreferences({ sound: false, vibration: false });
    expect(s.notifier.reapplied).toEqual([{ sound: false, vibration: false }]);
  });

  it('are used when scheduling', async () => {
    const s = await setup();
    await s.service.savePreferences({ sound: false, vibration: true });
    await s.service.start(s.attentionId, START);
    expect(s.notifier.scheduleCalls.at(-1)?.preferences).toEqual({ sound: false, vibration: true });
  });

  it('are saved even if the system cannot reapply them', async () => {
    const s = await setup();
    s.notifier.reapply = async () => {
      throw new Error('boom');
    };
    await expect(
      s.service.savePreferences({ sound: false, vibration: true }),
    ).resolves.toBeUndefined();
    expect(await s.build().preferences()).toEqual({ sound: false, vibration: true });
  });

  it('fall back to the defaults when the saved value is damaged', async () => {
    const s = await setup();
    await s.store.services.unitOfWork.run((tx) =>
      tx.exec('INSERT INTO device_setting (key, value) VALUES (?, ?)', [
        ALERT_PREFERENCES_KEY,
        '{roto',
      ]),
    );
    expect(await s.service.preferences()).toEqual(DEFAULT_ALERT_PREFERENCES);
  });
});
