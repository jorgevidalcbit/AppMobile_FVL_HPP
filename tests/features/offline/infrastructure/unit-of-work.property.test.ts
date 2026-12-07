/**
 * Property test (PBT-01): a transaction interrupted at any point leaves
 * neither the record nor its pending operation; one that finishes leaves both
 * (BR-DB-01, CA-E02.1).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import { createSerializedAccess } from '../../../../src/features/offline/infrastructure/serialized-access';
import { createSqliteUnitOfWork } from '../../../../src/features/offline/infrastructure/sqlite-unit-of-work';
import { insertAttentionRows } from '../../../support/attention-rows';
import { openAt } from '../../../support/schema';

describe('unit of work atomicity', () => {
  it('writes record and operation both or none, whatever the interruption point', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 6 }),
        fc.option(fc.integer({ min: 0, max: 11 }), { nil: null }),
        async (pairs, interruptAt) => {
          const database = await openAt(3);
          const uow = createSqliteUnitOfWork(createSerializedAccess(async () => database));
          let step = 0;
          const tick = (): void => {
            if (step === interruptAt) {
              throw new Error('interrupción simulada');
            }
            step += 1;
          };
          const outcome = await uow
            .run(async (tx) => {
              for (let index = 0; index < pairs; index += 1) {
                await insertAttentionRows(tx, `a${index}`, tick);
              }
            })
            .then(
              () => 'committed',
              () => 'rolled-back',
            );
          const attentions = (
            await database.first<{ total: number }>('SELECT COUNT(*) AS total FROM attention')
          )?.total;
          const operations = (
            await database.first<{ total: number }>('SELECT COUNT(*) AS total FROM outbox')
          )?.total;
          const finishes = interruptAt === null || interruptAt >= pairs * 2;
          expect(outcome).toBe(finishes ? 'committed' : 'rolled-back');
          expect(attentions).toBe(finishes ? pairs : 0);
          expect(operations).toBe(attentions);
        },
      ),
      { numRuns: 40 },
    );
  });
});
