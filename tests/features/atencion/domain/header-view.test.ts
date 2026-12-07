/**
 * Tests for the header view model: what is shown with only the data of this unit, and how the
 * slots of the later stories fill with synthetic events (CA-E06.1 to CA-E06.5). Since HU-07 the
 * stage of the hemorrhage also arrives calculated by the rules (D7-13).
 *
 * @author Jorge Vidal Orozco
 * @version 1.2.0
 */

import {
  AVAILABLE_HEADER_ACTIONS,
  buildHeader,
  HEADER_ACTIONS,
  levelOf,
} from '../../../../src/features/atencion/domain';
import {
  closedAttention,
  decisionEvent,
  HEADER_ATTENTION_ID,
  measurementEvent,
  openAttention,
  startEvent,
  T0,
} from '../../../support/header-fixtures';

const NOW = T0 + 10 * 60_000;

const header = (
  events: Parameters<typeof buildHeader>[0]['events'],
  overrides: Partial<Parameters<typeof buildHeader>[0]> = {},
) =>
  buildHeader({
    attention: openAttention(),
    events,
    syncState: 'saved',
    now: NOW,
    ...overrides,
  });

describe('buildHeader with the data of this unit', () => {
  it('has the level, the code and the sync state, and nothing else', () => {
    expect(header([startEvent('LOW')])).toEqual({
      attentionId: HEADER_ATTENTION_ID,
      code: 'HPP-A000-0001',
      level: 'LOW',
      syncState: 'saved',
      ic: null,
      volumeMl: null,
      stage: null,
      massive: false,
      stopwatch: null,
      nextMilestone: null,
      actions: [],
      closed: false,
    });
  });

  it.each(['LOW', 'MEDIUM_HIGH'] as const)('takes the level %s from the start event', (level) => {
    expect(header([startEvent(level)]).level).toBe(level);
  });

  it.each(['saved', 'pending', 'synced', 'error', 'conflict'] as const)(
    'carries the sync state %s as it is',
    (syncState) => {
      expect(header([startEvent()], { syncState }).syncState).toBe(syncState);
    },
  );

  it('shows no IC and no volume without measurements (CA-E06.2)', () => {
    const view = header([startEvent()]);
    expect(view.ic).toBeNull();
    expect(view.volumeMl).toBeNull();
  });

  it('has no level when there is no start event, instead of inventing one', () => {
    expect(header([]).level).toBeNull();
  });

  it('is not closed while the attention is open', () => {
    expect(header([startEvent()]).closed).toBe(false);
  });

  it('is closed when the attention is closed (CA-E06.5)', () => {
    expect(header([startEvent()], { attention: closedAttention() }).closed).toBe(true);
  });

  it('carries no patient identity: the view has only the fields of the design', () => {
    expect(Object.keys(header([startEvent()])).sort()).toEqual(
      [
        'actions',
        'attentionId',
        'closed',
        'code',
        'ic',
        'level',
        'massive',
        'nextMilestone',
        'stage',
        'stopwatch',
        'syncState',
        'volumeMl',
      ].sort(),
    );
  });
});

describe('buildHeader measurements (CA-E06.2, CA-E06.4)', () => {
  it('shows the IC with two decimals and a comma, and the volume, with one confirmed measurement', () => {
    const view = header([startEvent(), measurementEvent({ ic: 1.1, volumeMl: 450 })]);
    expect(view.ic).toBe('1,10');
    expect(view.volumeMl).toBe(450);
  });

  it('uses the latest confirmed measurement', () => {
    const view = header([
      startEvent(),
      measurementEvent({ eventId: 'm1', at: T0 + 60_000, ic: 0.8, volumeMl: 200 }),
      measurementEvent({ eventId: 'm2', at: T0 + 120_000, ic: 1.3, volumeMl: 600 }),
    ]);
    expect(view.ic).toBe('1,30');
    expect(view.volumeMl).toBe(600);
  });

  it('ignores a measurement that is not confirmed', () => {
    const view = header([
      startEvent(),
      measurementEvent({ eventId: 'm1', ic: 0.9, volumeMl: 100 }),
      measurementEvent({ eventId: 'm2', at: T0 + 300_000, ic: 2, volumeMl: 900, confirmed: false }),
    ]);
    expect(view.ic).toBe('0,90');
    expect(view.volumeMl).toBe(100);
  });

  it('shows nothing when the only measurement is not confirmed', () => {
    const view = header([startEvent(), measurementEvent({ confirmed: false })]);
    expect(view.ic).toBeNull();
    expect(view.volumeMl).toBeNull();
  });

  it('shows the volume alone when the measurement has no IC, and the IC alone without volume', () => {
    expect(header([measurementEvent({ ic: null, volumeMl: 300 })])).toMatchObject({
      ic: null,
      volumeMl: 300,
    });
    expect(header([measurementEvent({ ic: 1.2, volumeMl: null })])).toMatchObject({
      ic: '1,20',
      volumeMl: null,
    });
  });

  it.each([-1, 11, Number.NaN])('treats an IC of %d as not measured', (ic) => {
    expect(header([measurementEvent({ ic })]).ic).toBeNull();
  });

  it.each([-5, Number.NaN])('treats a volume of %d as not measured', (volumeMl) => {
    expect(header([measurementEvent({ volumeMl })]).volumeMl).toBeNull();
  });
});

describe('buildHeader with a confirmed HPP (CA-E06.3)', () => {
  const confirmed = [startEvent(), decisionEvent({ at: T0 + 120_000, stage: 2 })];

  it('shows the stage, the stopwatch and the actions', () => {
    const view = header(confirmed);
    expect(view.stage).toBe(2);
    expect(view.stopwatch).toEqual({ startedAt: T0 + 120_000, elapsedMs: NOW - (T0 + 120_000) });
    expect(view.actions).toEqual(['reevaluate', 'history', 'contact-padrino']);
  });

  it('shows none of them while the HPP is not confirmed', () => {
    const view = header([
      startEvent(),
      decisionEvent({ confirmsHpp: false, stage: 3, massive: true }),
    ]);
    expect(view.stage).toBeNull();
    expect(view.massive).toBe(false);
    expect(view.stopwatch).toBeNull();
    expect(view.actions).toEqual([]);
  });

  it('starts the stopwatch at the first confirmation, not at a later one', () => {
    const view = header([
      startEvent(),
      decisionEvent({ eventId: 'd1', at: T0 + 100_000, stage: 1 }),
      decisionEvent({ eventId: 'd2', at: T0 + 400_000, stage: 2 }),
    ]);
    expect(view.stopwatch?.startedAt).toBe(T0 + 100_000);
    expect(view.stage).toBe(2);
  });

  it('never has a negative elapsed time, even with a clock behind the confirmation', () => {
    expect(header(confirmed, { now: T0 }).stopwatch?.elapsedMs).toBe(0);
  });

  it('marks the massive hemorrhage from the latest decision that says it', () => {
    const view = header([
      startEvent(),
      decisionEvent({ eventId: 'd1', at: T0 + 100_000, massive: true }),
      decisionEvent({ eventId: 'd2', at: T0 + 200_000, massive: null, stage: 3 }),
    ]);
    expect(view.massive).toBe(true);
    expect(view.stage).toBe(3);
  });

  it('clears the massive mark when a later decision says it is over', () => {
    const view = header([
      startEvent(),
      decisionEvent({ eventId: 'd1', at: T0 + 100_000, massive: true }),
      decisionEvent({ eventId: 'd2', at: T0 + 200_000, massive: false }),
    ]);
    expect(view.massive).toBe(false);
  });

  it('keeps the stage as null when no decision brings one', () => {
    expect(header([startEvent(), decisionEvent({ stage: null })]).stage).toBeNull();
  });
});

describe('buildHeader with the stage calculated by the rules (HU-07, D7-13)', () => {
  it.each([1, 2, 3] as const)(
    'shows the stage %i with no decision event at all',
    (derivedStage) => {
      const view = header([startEvent(), measurementEvent()], { derivedStage });
      expect(view.stage).toBe(derivedStage);
      // El estadio calculado no trae cronómetro ni acciones: son de otras historias.
      expect(view.stopwatch).toBeNull();
      expect(view.actions).toEqual([]);
      expect(view.massive).toBe(false);
    },
  );

  it('shows no stage when the rules give none, or nothing is given', () => {
    expect(header([startEvent()], { derivedStage: null }).stage).toBeNull();
    expect(header([startEvent()]).stage).toBeNull();
  });

  it('lets the stage of a confirming decision event win over the calculated one', () => {
    const view = header([startEvent(), decisionEvent({ at: T0 + 120_000, stage: 3 })], {
      derivedStage: 1,
    });
    expect(view.stage).toBe(3);
  });

  it('uses the calculated stage when the decision event brings none', () => {
    const view = header([startEvent(), decisionEvent({ stage: null })], { derivedStage: 2 });
    expect(view.stage).toBe(2);
  });

  it('uses the calculated stage when the decision does not confirm the HPP', () => {
    const view = header([startEvent(), decisionEvent({ confirmsHpp: false, stage: 3 })], {
      derivedStage: 2,
    });
    expect(view.stage).toBe(2);
  });
});

describe('buildHeader actions of the reevaluation (HU-06, E-09)', () => {
  it('offers the three header actions, including «Contactar Hospital Padrino» (HU-13)', () => {
    expect(AVAILABLE_HEADER_ACTIONS).toEqual(['reevaluate', 'history', 'contact-padrino']);
    expect(HEADER_ACTIONS).toEqual(['reevaluate', 'history', 'contact-padrino']);
  });

  it('shows the actions when the rules derive the confirmation, with no decision event saved', () => {
    const view = header([startEvent()], {
      derivedConfirmed: true,
      actions: AVAILABLE_HEADER_ACTIONS,
    });
    expect(view.actions).toEqual(['reevaluate', 'history', 'contact-padrino']);
  });

  it('shows no action while neither a decision nor the rules confirm the HPP', () => {
    const view = header([startEvent()], {
      derivedConfirmed: false,
      actions: AVAILABLE_HEADER_ACTIONS,
    });
    expect(view.actions).toEqual([]);
  });

  it('keeps the three actions by default, as before', () => {
    expect(header([startEvent()], { derivedConfirmed: true }).actions).toEqual([
      'reevaluate',
      'history',
      'contact-padrino',
    ]);
  });

  it('does not start the stopwatch or the massive mark from the derived confirmation alone', () => {
    const view = header([startEvent()], { derivedConfirmed: true });
    expect(view.stopwatch).toBeNull();
    expect(view.massive).toBe(false);
  });
});

describe('buildHeader next milestone', () => {
  const milestones = [
    { minute: 30, label: 'Hito de 30 minutos' },
    { minute: 10, label: 'Hito de 10 minutos' },
    { minute: 60, label: 'Hito de 60 minutos' },
  ];
  const confirmed = (now: number) =>
    header([startEvent(), decisionEvent({ at: T0 })], { milestones, now });

  it('is the first milestone after the elapsed time, whatever the order of the list', () => {
    expect(confirmed(T0 + 5 * 60_000).nextMilestone).toEqual({
      minute: 10,
      label: 'Hito de 10 minutos',
    });
    expect(confirmed(T0 + 10 * 60_000).nextMilestone).toEqual({
      minute: 30,
      label: 'Hito de 30 minutos',
    });
    expect(confirmed(T0 + 59 * 60_000).nextMilestone?.minute).toBe(60);
  });

  it('is null once every milestone passed', () => {
    expect(confirmed(T0 + 61 * 60_000).nextMilestone).toBeNull();
  });

  it('is null without a confirmed HPP or without milestones', () => {
    expect(header([startEvent()], { milestones }).nextMilestone).toBeNull();
    expect(header([startEvent(), decisionEvent()]).nextMilestone).toBeNull();
  });

  it('does not change the list it receives', () => {
    const copy = milestones.map((milestone) => ({ ...milestone }));
    confirmed(T0 + 5 * 60_000);
    expect(milestones).toEqual(copy);
  });
});

describe('buildHeader purity', () => {
  it('does not change the events it receives', () => {
    const events = [decisionEvent({ at: T0 + 5 }), startEvent(), measurementEvent()];
    const before = events.map((event) => event.eventId);
    header(events);
    expect(events.map((event) => event.eventId)).toEqual(before);
  });

  it('gives the same view for the same input', () => {
    const events = [startEvent(), measurementEvent(), decisionEvent()];
    expect(header(events)).toEqual(header(events));
  });

  it('breaks a tie of hours by event id, so the result does not depend on the order', () => {
    const first = measurementEvent({ eventId: 'm-a', at: T0 + 1, ic: 0.7, volumeMl: 100 });
    const second = measurementEvent({ eventId: 'm-b', at: T0 + 1, ic: 1.4, volumeMl: 700 });
    expect(header([first, second])).toEqual(header([second, first]));
    expect(header([second, first]).ic).toBe('1,40');
  });
});

describe('levelOf (CA-01.5, CA-01.6)', () => {
  it('is null while the attention has no start event', () => {
    expect(levelOf([])).toBeNull();
    expect(levelOf([measurementEvent(), decisionEvent()])).toBeNull();
  });

  it.each(['LOW', 'MEDIUM_HIGH'] as const)('is the level of the start event: %s', (level) => {
    expect(levelOf([measurementEvent(), startEvent(level)])).toBe(level);
  });

  it('keeps the level of the first start event by hour, so it never changes (CA-01.6)', () => {
    const first = startEvent('LOW', 'e-start-1', T0);
    const later = startEvent('MEDIUM_HIGH', 'e-start-2', T0 + 60_000);
    expect(levelOf([later, first])).toBe('LOW');
    expect(levelOf([first, later])).toBe('LOW');
  });

  it('is the level that the header shows', () => {
    const events = [startEvent('MEDIUM_HIGH'), measurementEvent()];
    expect(header(events).level).toBe(levelOf(events));
  });
});

describe('buildHeader mark of massive hemorrhage derived by the rules (HU-10)', () => {
  it('shows the banner when the rules mark it and the HPP is confirmed, with no decision event', () => {
    const view = header([startEvent()], { derivedConfirmed: true, derivedMassive: true });
    expect(view.massive).toBe(true);
    expect(view.stopwatch).toBeNull();
  });

  it('shows nothing while the rules do not mark it', () => {
    expect(header([startEvent()], { derivedConfirmed: true, derivedMassive: false }).massive).toBe(
      false,
    );
  });

  it('does not show the mark without a confirmed HPP, whatever the rules derive', () => {
    expect(header([startEvent()], { derivedConfirmed: false, derivedMassive: true }).massive).toBe(
      false,
    );
  });

  it('keeps the mark on when a later decision says it is over, as the rule does (R-MA-01)', () => {
    const view = header(
      [
        startEvent(),
        decisionEvent({ eventId: 'd1', at: T0 + 100_000, massive: true }),
        decisionEvent({ eventId: 'd2', at: T0 + 200_000, massive: false }),
      ],
      { derivedMassive: true },
    );
    expect(view.massive).toBe(true);
  });
});

describe('buildHeader stopwatch from the confirmation of the rules (HU-12, N-06)', () => {
  const CONFIRMED_AT = T0 + 120_000;
  const rules = { derivedConfirmed: true, derivedConfirmedAt: CONFIRMED_AT };

  it('starts at the confirmation instant that the rules give, with no decision event', () => {
    const view = header([startEvent()], rules);
    expect(view.stopwatch).toEqual({ startedAt: CONFIRMED_AT, elapsedMs: NOW - CONFIRMED_AT });
  });

  it('needs the HPP to be confirmed: an instant alone does not start it', () => {
    expect(header([startEvent()], { derivedConfirmedAt: CONFIRMED_AT }).stopwatch).toBeNull();
    expect(header([startEvent()], { derivedConfirmed: true }).stopwatch).toBeNull();
  });

  it('ignores an instant that is not a number', () => {
    expect(
      header([startEvent()], { derivedConfirmed: true, derivedConfirmedAt: Number.NaN }).stopwatch,
    ).toBeNull();
    expect(
      header([startEvent()], { derivedConfirmed: true, derivedConfirmedAt: null }).stopwatch,
    ).toBeNull();
  });

  it('lets an event of decision win, as before (one stopwatch per attention)', () => {
    const view = header([startEvent(), decisionEvent({ at: T0 + 60_000 })], rules);
    expect(view.stopwatch?.startedAt).toBe(T0 + 60_000);
  });

  it('never goes negative if the phone clock is behind the confirmation', () => {
    expect(
      header([startEvent()], { ...rules, now: CONFIRMED_AT - 5_000 }).stopwatch?.elapsedMs,
    ).toBe(0);
  });

  it('names the next milestone from the milestones of the rules', () => {
    const milestones = [
      { minute: 5, label: 'diagnóstico' },
      { minute: 10, label: 'manejo con medicamentos' },
    ];
    const at = (minutes: number) =>
      header([startEvent()], { ...rules, milestones, now: CONFIRMED_AT + minutes * 60_000 });
    expect(at(0).nextMilestone).toEqual(milestones[0]);
    expect(at(5).nextMilestone).toEqual(milestones[1]);
    expect(at(10).nextMilestone).toBeNull();
  });
});
