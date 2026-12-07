/**
 * Property test (PBT-01): reading back what was saved returns the same
 * attention, state change and start event, for any valid new attention.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import { COMPLEXITY_LEVELS } from '../../../../src/features/atencion/domain';
import { recordsFor, setupAttentionStore } from '../../../support/attention-fixtures';

describe('attention round trip', () => {
  it('reads back exactly what was saved', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 4_000_000 }),
        fc.integer({ min: 0, max: 2_000_000_000_000 }),
        fc.constantFrom(...COMPLEXITY_LEVELS),
        fc.string({ minLength: 1, maxLength: 20 }),
        async (n, openedAt, complexity, userId) => {
          const s = setupAttentionStore();
          const records = recordsFor({ n, openedAt, complexity, userId });
          await s.save(records);
          const reader = await s.reader();
          const id = records.attention.attentionId;
          expect(await s.repository.find(reader, id)).toEqual(records.attention);
          expect(await s.repository.stateChangesOf(reader, id)).toEqual([records.stateChange]);
          // La base asigna el orden de inserción: es el primer evento guardado.
          expect(await s.repository.startEventOf(reader, id)).toEqual({
            ...records.startEvent,
            recordedSeq: 1,
          });
        },
      ),
      { numRuns: 30 },
    );
  });
});
