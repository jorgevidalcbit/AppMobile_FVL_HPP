/**
 * Property of the stopwatch milestones (HU-12, CA-12.15 · PBT): for any current instant after the
 * start, the milestones emitted are exactly the ones that have elapsed and each one is emitted at
 * most once, even if the app restarts (what was delivered survives the restart). The emission is
 * simulated as the app does it: ask which milestones are due given the delivered ones, deliver
 * them, ask again at a later instant.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import {
  dueMilestones,
  MS_PER_MINUTE,
  normalizeMilestones,
  timelineOf,
  type Milestone,
} from '../../../../src/features/atencion/domain';

const CATALOG: readonly Milestone[] = [
  { minute: 5, intervention: 'diagnóstico' },
  { minute: 10, intervention: 'manejo con medicamentos' },
  { minute: 15, intervention: 'traje antichoque no neumático' },
  { minute: 20, intervention: 'balón' },
  { minute: 30, intervention: 'decisión de cirugía' },
];

const reachedAt = (elapsedMs: number): readonly number[] =>
  CATALOG.filter((milestone) => elapsedMs >= milestone.minute * MS_PER_MINUTE).map((m) => m.minute);

// Instantes crecientes (en milisegundos desde el inicio) con un reinicio de la app en alguno.
const timeline = fc.record({
  steps: fc.array(fc.integer({ min: 0, max: 12 * MS_PER_MINUTE }), { minLength: 1, maxLength: 12 }),
  restartAt: fc.array(fc.boolean(), { minLength: 12, maxLength: 12 }),
});

describe('emission of milestones · property', () => {
  it('emits exactly the milestones that have elapsed, each at most once, across restarts', () => {
    fc.assert(
      fc.property(timeline, ({ steps, restartAt }) => {
        let delivered: number[] = [];
        const emitted: number[] = [];
        let elapsed = 0;
        steps.forEach((step, index) => {
          elapsed += step;
          if (restartAt[index]) {
            // Reinicio: se pierde lo que estaba en memoria; lo entregado se leyó de la base.
            delivered = [...delivered];
          }
          const due = dueMilestones(CATALOG, elapsed, delivered).map((m) => m.minute);
          emitted.push(...due);
          delivered = [...delivered, ...due];
        });
        expect(new Set(emitted).size).toBe(emitted.length);
        expect([...emitted].sort((a, b) => a - b)).toEqual(reachedAt(elapsed));
      }),
    );
  });

  it('never emits something that has not elapsed, whatever was delivered', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 40 * MS_PER_MINUTE }),
        fc.subarray([5, 10, 15, 20, 30]),
        (elapsed, delivered) => {
          const due = dueMilestones(CATALOG, elapsed, delivered).map((m) => m.minute);
          expect(due.every((minute) => elapsed >= minute * MS_PER_MINUTE)).toBe(true);
          expect(due.some((minute) => delivered.includes(minute))).toBe(false);
          expect(
            [...due, ...delivered.filter((m) => elapsed >= m * MS_PER_MINUTE)].sort(
              (a, b) => a - b,
            ),
          ).toEqual(
            reachedAt(elapsed).filter(
              (minute) => due.includes(minute) || delivered.includes(minute),
            ),
          );
        },
      ),
    );
  });

  it('keeps the timeline consistent with the elapsed time', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 45 * MS_PER_MINUTE }), (elapsed) => {
        const points = timelineOf(CATALOG, elapsed);
        expect(points.filter((p) => p.state === 'next').length).toBeLessThanOrEqual(1);
        expect(points.filter((p) => p.state === 'reached').map((p) => p.minute)).toEqual(
          reachedAt(elapsed),
        );
        expect(points.map((p) => p.minute)).toEqual(
          normalizeMilestones(CATALOG).map((m) => m.minute),
        );
      }),
    );
  });
});
