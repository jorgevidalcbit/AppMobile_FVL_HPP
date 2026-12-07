/**
 * Property tests (PBT-01) for the header: `formatIC` reads back to the same rounded value and has
 * the shape of the design, and `buildHeader` does not depend on the order the events were saved in.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import {
  buildHeader,
  formatIC,
  IC_MAX,
  IC_MIN,
  parseIC,
  type HeaderEvent,
} from '../../../../src/features/atencion/domain';
import {
  decisionEvent,
  measurementEvent,
  openAttention,
  startEvent,
  T0,
} from '../../../support/header-fixtures';

const icValue = fc.double({ min: IC_MIN, max: IC_MAX, noNaN: true });

describe('formatIC', () => {
  it('has two decimals and a comma for every IC in the range', async () => {
    await fc.assert(
      fc.property(icValue, (value) => {
        expect(formatIC(value)).toMatch(/^\d{1,2},\d{2}$/);
      }),
    );
  });

  it('reads back to the same value rounded to two decimals (round trip)', async () => {
    await fc.assert(
      fc.property(icValue, (value) => {
        expect(parseIC(formatIC(value))).toBe(Number(value.toFixed(2)));
      }),
    );
  });

  it('is stable: formatting what was read gives the same text', async () => {
    await fc.assert(
      fc.property(icValue, (value) => {
        const text = formatIC(value);
        const read = parseIC(text);
        expect(read).not.toBeNull();
        expect(formatIC(read ?? 0)).toBe(text);
      }),
    );
  });

  it('never decreases as the IC grows', async () => {
    await fc.assert(
      fc.property(icValue, icValue, (first, second) => {
        const low = Math.min(first, second);
        const high = Math.max(first, second);
        expect(parseIC(formatIC(low)) ?? 0).toBeLessThanOrEqual(parseIC(formatIC(high)) ?? 0);
      }),
    );
  });
});

// Eventos sintéticos con horas y ids variados; las horas pueden empatar para probar el desempate por id.
const eventArb: fc.Arbitrary<HeaderEvent> = fc.oneof(
  fc
    .tuple(fc.nat({ max: 40 }), fc.nat({ max: 9 }), icValue, fc.nat({ max: 2000 }), fc.boolean())
    .map(([minute, n, ic, volumeMl, confirmed]) =>
      measurementEvent({
        eventId: `m-${n}-${minute}`,
        at: T0 + minute * 1000,
        ic,
        volumeMl,
        confirmed,
      }),
    ),
  fc
    .tuple(
      fc.nat({ max: 40 }),
      fc.nat({ max: 9 }),
      fc.boolean(),
      fc.constantFrom(1 as const, 2 as const, 3 as const, null),
      fc.constantFrom(true, false, null),
    )
    .map(([minute, n, confirmsHpp, stage, massive]) =>
      decisionEvent({
        eventId: `d-${n}-${minute}`,
        at: T0 + minute * 1000,
        confirmsHpp,
        stage,
        massive,
      }),
    ),
);

const eventsArb = fc
  .array(eventArb, { maxLength: 12 })
  // Un evento por identificador, como en la base: dos con el mismo id no pueden existir.
  .map((events) => [...new Map(events.map((event) => [event.eventId, event])).values()]);

const buildFrom = (events: readonly HeaderEvent[], now: number) =>
  buildHeader({
    attention: openAttention(),
    events: [startEvent(), ...events],
    syncState: 'pending',
    now,
  });

describe('buildHeader', () => {
  it('does not depend on the order the events were saved in', async () => {
    await fc.assert(
      fc.property(
        eventsArb,
        fc.integer({ min: T0, max: T0 + 3_600_000 }),
        fc.integer({ min: 0, max: 1_000_000 }),
        (events, now, seed) => {
          // Una permutación determinista a partir de la semilla (el arnés no trae `fc.shuffledSubarray`).
          const shuffled = [...events].sort(
            (first, second) =>
              ((first.eventId.length * 31 + seed) % 7) -
                ((second.eventId.length * 31 + seed) % 7) ||
              (first.eventId < second.eventId ? 1 : -1),
          );
          expect(buildFrom(shuffled, now)).toEqual(buildFrom(events, now));
          expect(buildFrom([...events].reverse(), now)).toEqual(buildFrom(events, now));
        },
      ),
    );
  });

  it('is pure: the same input gives the same view and the input is not changed', async () => {
    await fc.assert(
      fc.property(eventsArb, fc.integer({ min: T0, max: T0 + 3_600_000 }), (events, now) => {
        const before = JSON.stringify(events);
        expect(buildFrom(events, now)).toEqual(buildFrom(events, now));
        expect(JSON.stringify(events)).toBe(before);
      }),
    );
  });

  it('never shows the stage, the stopwatch or the actions without a confirmed HPP', async () => {
    await fc.assert(
      fc.property(eventsArb, fc.integer({ min: T0, max: T0 + 3_600_000 }), (events, now) => {
        const view = buildFrom(events, now);
        const confirmed = events.some(
          (event) => event.class === 'HPP_DECISION' && Reflect.get(event, 'confirmsHpp') === true,
        );
        if (!confirmed) {
          expect(view.stage).toBeNull();
          expect(view.stopwatch).toBeNull();
          expect(view.nextMilestone).toBeNull();
          expect(view.actions).toEqual([]);
          expect(view.massive).toBe(false);
        }
        expect(view.actions.length === 0 || view.actions.length === 3).toBe(true);
      }),
    );
  });

  it('shows an IC only with the shape of the design, and only with a confirmed measurement', async () => {
    await fc.assert(
      fc.property(eventsArb, (events) => {
        const view = buildFrom(events, T0);
        if (view.ic !== null) {
          expect(view.ic).toMatch(/^\d{1,2},\d{2}$/);
          expect(
            events.some(
              (event) => event.class === 'HPP_MEDICION' && Reflect.get(event, 'confirmed') === true,
            ),
          ).toBe(true);
        }
      }),
    );
  });

  it('has a non negative elapsed time that grows with the clock', async () => {
    await fc.assert(
      fc.property(
        eventsArb,
        fc.integer({ min: T0, max: T0 + 1_000_000 }),
        fc.nat({ max: 1_000_000 }),
        (events, now, extra) => {
          const first = buildFrom(events, now).stopwatch;
          const later = buildFrom(events, now + extra).stopwatch;
          if (first !== null && later !== null) {
            expect(first.elapsedMs).toBeGreaterThanOrEqual(0);
            expect(later.elapsedMs).toBeGreaterThanOrEqual(first.elapsedMs);
          }
        },
      ),
    );
  });
});
