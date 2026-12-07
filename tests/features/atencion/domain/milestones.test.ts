/**
 * Tests for the arithmetic of the stopwatch milestones (HU-12, CA-12.3, CA-12.4, CA-12.5, CA-12.12):
 * a milestone is due at exactly its minute (not one second before), each one is delivered once, the
 * milestones already delivered are an input, the timeline marks reached, next and pending, and a late
 * alert shows only the last due milestone. All the data are fictional.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  alertOf,
  dueInstantOf,
  dueMilestones,
  elapsedSince,
  isReached,
  lastReachedOf,
  LIVE_ALERT_WINDOW_MS,
  milestoneMessage,
  MS_PER_MINUTE,
  normalizeMilestones,
  timelineOf,
  upcomingMilestones,
  type Milestone,
} from '../../../../src/features/atencion/domain';

const CATALOG: readonly Milestone[] = [
  { minute: 5, intervention: 'diagnóstico' },
  { minute: 10, intervention: 'manejo con medicamentos' },
  { minute: 15, intervention: 'traje antichoque no neumático' },
  { minute: 20, intervention: 'balón' },
  { minute: 30, intervention: 'decisión de cirugía' },
];

const at = (minutes: number, seconds = 0): number => minutes * MS_PER_MINUTE + seconds * 1000;
const dueMinutes = (elapsedMs: number, delivered: readonly number[] = []): readonly number[] =>
  dueMilestones(CATALOG, elapsedMs, delivered).map((milestone) => milestone.minute);

describe('dueMilestones · the minute is exact (CA-12.3)', () => {
  it.each([5, 10, 15, 20, 30])(
    'minute %i is not due at one second before and is due at the minute',
    (minute) => {
      expect(dueMinutes(at(minute - 1, 59))).not.toContain(minute);
      expect(dueMinutes(at(minute))).toContain(minute);
      expect(dueMinutes(at(minute, 1))).toContain(minute);
    },
  );

  it('has nothing due at the start and at 04:59', () => {
    expect(dueMinutes(0)).toEqual([]);
    expect(dueMinutes(at(4, 59))).toEqual([]);
  });

  it('lists the milestones in order and skips the ones already delivered (CA-12.5)', () => {
    expect(dueMinutes(at(16))).toEqual([5, 10, 15]);
    expect(dueMinutes(at(16), [5, 10])).toEqual([15]);
    expect(dueMinutes(at(16), [5, 10, 15])).toEqual([]);
  });

  it('keeps a delivered milestone delivered even if the clock goes back (CA-12.11)', () => {
    const delivered = [5, 10];
    expect(dueMinutes(at(1), delivered)).toEqual([]);
    expect(dueMinutes(at(11), delivered)).toEqual([]);
  });
});

describe('elapsed time', () => {
  it('is never negative when the phone clock is behind the start', () => {
    expect(elapsedSince(10_000, 4_000)).toBe(0);
    expect(elapsedSince(10_000, 70_000)).toBe(60_000);
  });

  it('gives the due instant of a milestone', () => {
    expect(dueInstantOf(1_000, 5)).toBe(1_000 + 5 * MS_PER_MINUTE);
    expect(isReached(5, at(5))).toBe(true);
    expect(isReached(5, at(5) - 1)).toBe(false);
  });
});

describe('upcomingMilestones', () => {
  it('lists what is still to come and not delivered, for the local notifications', () => {
    expect(upcomingMilestones(CATALOG, at(12), []).map((m) => m.minute)).toEqual([15, 20, 30]);
    expect(upcomingMilestones(CATALOG, at(0), [5]).map((m) => m.minute)).toEqual([10, 15, 20, 30]);
    expect(upcomingMilestones(CATALOG, at(31), [])).toEqual([]);
  });
});

describe('milestoneMessage · MSG-14 (CA-12.4)', () => {
  it('says the minute and the intervention of each milestone', () => {
    expect(CATALOG.map(milestoneMessage)).toEqual([
      'Minuto 5: diagnóstico.',
      'Minuto 10: manejo con medicamentos.',
      'Minuto 15: traje antichoque no neumático.',
      'Minuto 20: balón.',
      'Minuto 30: decisión de cirugía.',
    ]);
  });
});

describe('normalizeMilestones', () => {
  it('orders by minute and drops invalid and repeated minutes', () => {
    const messy: Milestone[] = [
      { minute: 20, intervention: 'balón' },
      { minute: 5, intervention: 'diagnóstico' },
      { minute: 5, intervention: 'repetido' },
      { minute: 0, intervention: 'cero' },
      { minute: -3, intervention: 'negativo' },
      { minute: 7.5, intervention: 'fraccionario' },
      { minute: 12, intervention: '   ' },
    ];
    expect(normalizeMilestones(messy)).toEqual([
      { minute: 5, intervention: 'diagnóstico' },
      { minute: 20, intervention: 'balón' },
    ]);
  });
});

describe('timelineOf · the line of P-07 (CA-12.12)', () => {
  const statesAt = (elapsedMs: number) => timelineOf(CATALOG, elapsedMs).map((p) => p.state);

  it('marks the first one as next at the start', () => {
    expect(statesAt(0)).toEqual(['next', 'pending', 'pending', 'pending', 'pending']);
  });

  it('marks reached, next and pending around the current minute', () => {
    expect(statesAt(at(12))).toEqual(['reached', 'reached', 'next', 'pending', 'pending']);
  });

  it('marks everything as reached after minute 30', () => {
    expect(statesAt(at(45))).toEqual(['reached', 'reached', 'reached', 'reached', 'reached']);
  });

  it('finds the last milestone reached', () => {
    expect(lastReachedOf(CATALOG, at(4, 59))).toBeNull();
    expect(lastReachedOf(CATALOG, at(5))?.minute).toBe(5);
    expect(lastReachedOf(CATALOG, at(29, 59))?.minute).toBe(20);
    expect(lastReachedOf(CATALOG, at(300))?.minute).toBe(30);
  });
});

describe('alertOf · what the app shows (CA-12.5)', () => {
  const START = 1_000_000;

  it('is empty when nothing is due', () => {
    expect(alertOf([], START, START)).toBeNull();
  });

  it('is live when the milestone was just reached', () => {
    const due = dueMilestones(CATALOG, at(5), []);
    const alert = alertOf(due, START, START + at(5) + 2_000);
    expect(alert?.milestone.minute).toBe(5);
    expect(alert?.live).toBe(true);
    expect(alert?.skipped).toEqual([]);
  });

  it('is late (no sound or vibration) once the window has passed', () => {
    const due = dueMilestones(CATALOG, at(5) + LIVE_ALERT_WINDOW_MS + 1, []);
    const alert = alertOf(due, START, START + at(5) + LIVE_ALERT_WINDOW_MS + 1);
    expect(alert?.live).toBe(false);
  });

  it('shows only the last due milestone and gives the earlier ones as skipped', () => {
    const due = dueMilestones(CATALOG, at(21), []);
    const alert = alertOf(due, START, START + at(21));
    expect(alert?.milestone.minute).toBe(20);
    expect(alert?.skipped.map((m) => m.minute)).toEqual([5, 10, 15]);
    expect(alert?.live).toBe(false);
  });
});
