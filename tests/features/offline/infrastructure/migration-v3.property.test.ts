/**
 * Property test (PBT-01) for the outbox rebuild: whatever a version-1 database
 * holds, the number of operations, their identifiers, their order and their
 * keys are preserved by the migration (CA-E02.6).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import { insertOutboxRow, migrateUpTo, openAt } from '../../../support/schema';

const legacyRow = fc.record({
  status: fc.constantFrom('pending', 'sending', 'failed'),
  attempts: fc.integer({ min: 0, max: 8 }),
  created_at: fc.integer({ min: 0, max: 2_000_000_000_000 }),
});

describe('outbox rebuild', () => {
  it('preserves count, identifiers, order and keys of version-1 operations', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(legacyRow, { maxLength: 12 }), async (rows) => {
        const database = await openAt(1);
        for (const [index, row] of rows.entries()) {
          await insertOutboxRow(database, `id-${index}`, { entity: 'note', ...row });
        }
        const before = await database.all<{ id: string; idempotency_key: string }>(
          'SELECT id, idempotency_key FROM outbox ORDER BY seq',
        );
        await migrateUpTo(database, 3);
        const after = await database.all<{ id: string; idempotency_key: string }>(
          'SELECT id, idempotency_key FROM outbox ORDER BY seq',
        );
        expect(after).toEqual(before);
        expect(after).toHaveLength(rows.length);
      }),
      { numRuns: 40 },
    );
  });
});
