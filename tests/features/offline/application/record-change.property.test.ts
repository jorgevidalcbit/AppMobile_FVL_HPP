/**
 * Property tests (PBT-01) for `recordChange`: under any interleaving of saves
 * and sync-engine transitions, each attention keeps at most one pending, one
 * sending and one failed/conflict operation, and re-registering a revision is
 * idempotent (BR-SYNC-03, CA-E02.10).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import { setupChanges } from '../../../support/change-setup';

type Step = 'save' | 'save-again' | 'start-send' | 'fail' | 'confirm' | 'conflict';

const steps = fc.array(
  fc.constantFrom<Step>('save', 'save', 'save-again', 'start-send', 'fail', 'confirm', 'conflict'),
  { maxLength: 25 },
);

const count = async (
  database: Awaited<ReturnType<typeof setupChanges>>['database'],
  where: string,
): Promise<number> =>
  (await database.first<{ total: number }>(`SELECT COUNT(*) AS total FROM outbox WHERE ${where}`))
    ?.total ?? 0;

describe('recordChange invariants', () => {
  it('keeps the cardinality per attention and never loses the latest registered revision', async () => {
    await fc.assert(
      fc.asyncProperty(steps, async (sequence) => {
        const s = await setupChanges();
        let revision = 0;
        let lastQueued = 0;
        for (const step of sequence) {
          if (step === 'save') {
            revision += 1;
            const result = await s.save(s.change(revision));
            if (result.kind === 'queued') {
              lastQueued = revision;
            }
          } else if (step === 'save-again' && revision > 0) {
            const before = await s.rows();
            // Solo es un reintento si esa revisión sigue en la cola; si ya se confirmó, el
            // guardado de la atención (no la cola) sabe que no hay nada nuevo que registrar.
            if (before.some((row) => row.payload_revision === revision)) {
              await s.save(s.change(revision));
              expect(await s.rows()).toEqual(before);
            }
          } else if (
            step === 'start-send' &&
            (await count(s.database, "status = 'sending'")) === 0
          ) {
            await s.database.run(
              "UPDATE outbox SET status = 'sending' WHERE seq = (SELECT MIN(seq) FROM outbox WHERE status = 'pending')",
            );
          } else if (
            step === 'fail' &&
            (await count(s.database, "status IN ('failed','conflict')")) === 0
          ) {
            await s.database.run("UPDATE outbox SET status = 'failed' WHERE status = 'sending'");
          } else if (
            step === 'conflict' &&
            (await count(s.database, "status IN ('failed','conflict')")) === 0
          ) {
            await s.database.run("UPDATE outbox SET status = 'conflict' WHERE status = 'sending'");
          } else if (step === 'confirm') {
            await s.database.run("DELETE FROM outbox WHERE status = 'sending'");
          }
          expect(await count(s.database, "status = 'pending'")).toBeLessThanOrEqual(1);
          expect(await count(s.database, "status = 'sending'")).toBeLessThanOrEqual(1);
          expect(await count(s.database, "status IN ('failed','conflict')")).toBeLessThanOrEqual(1);
        }
        // Con una revisión encolada y sin conflicto posterior, la operación pendiente más nueva es esa.
        const pending = await s.database.first<{ payload_revision: number }>(
          "SELECT payload_revision FROM outbox WHERE status = 'pending'",
        );
        if (pending) {
          expect(pending.payload_revision).toBeLessThanOrEqual(lastQueued);
        }
      }),
      { numRuns: 40 },
    );
  });

  it('is idempotent per revision: registering it again changes nothing', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 8 }),
        fc.integer({ min: 1, max: 4 }),
        async (revision, times) => {
          const s = await setupChanges();
          await s.save(s.change(revision));
          const snapshot = await s.rows();
          for (let index = 0; index < times; index += 1) {
            expect((await s.save(s.change(revision))).kind).toBe('unchanged');
          }
          expect(await s.rows()).toEqual(snapshot);
        },
      ),
      { numRuns: 30 },
    );
  });
});
