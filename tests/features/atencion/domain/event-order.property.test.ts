/**
 * Property test (PBT-01): the order of events depends only on (occurredAt,
 * eventId), not on the order in which they were inserted.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import { compareEvents } from '../../../../src/features/atencion/domain';

const event = fc.record({
  occurredAt: fc.integer({ min: 0, max: 20 }),
  eventId: fc
    .array(fc.constantFrom(...'0123456789abcdef'.split('')), { minLength: 1, maxLength: 4 })
    .map((digits) => digits.join('')),
});

describe('compareEvents', () => {
  it('gives the same sequence for any insertion order of distinct events', async () => {
    await fc.assert(
      fc.property(
        fc.uniqueArray(event, { selector: (item) => item.eventId, maxLength: 12 }),
        fc.integer({ min: 0, max: 1000 }),
        (events, rotation) => {
          const sorted = [...events].sort(compareEvents);
          const shift = events.length === 0 ? 0 : rotation % events.length;
          const rotated = [...events.slice(shift), ...events.slice(0, shift)].reverse();
          expect(rotated.sort(compareEvents)).toEqual(sorted);
        },
      ),
    );
  });

  it('is antisymmetric', async () => {
    await fc.assert(
      fc.property(event, event, (first, second) => {
        // `0 -` evita el cero negativo, que Object.is distingue del cero.
        expect(Math.sign(compareEvents(first, second))).toBe(
          0 - Math.sign(compareEvents(second, first)),
        );
      }),
    );
  });
});
