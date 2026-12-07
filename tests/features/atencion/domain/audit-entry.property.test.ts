/**
 * Property test (PBT-01) P20: replaying the audit entries of a history of changes, in order and from
 * an empty value, always gives the final value of each audited field; and the order in which the
 * entries are handed over does not matter.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import {
  auditedValuesOf,
  changesBetween,
  EMPTY_PATIENT_DATA,
  replayAudit,
  type AuditEntry,
  type PatientData,
} from '../../../../src/features/atencion/domain';

const patientData: fc.Arbitrary<PatientData> = fc
  .tuple(
    fc.option(
      fc
        .tuple(
          fc.integer({ min: 1900, max: 2026 }),
          fc.integer({ min: 1, max: 12 }),
          fc.integer({ min: 1, max: 28 }),
        )
        .map(
          ([year, month, day]) =>
            `${year.toString()}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`,
        ),
      { nil: null },
    ),
    fc.option(fc.integer({ min: 1, max: 5000 }), { nil: null }),
  )
  .map(([birthDate, weightTenthsKg]) => ({ birthDate, weightTenthsKg }));

// La historia de una atención: cada guardado cambia los datos y deja los registros de sus cambios.
const entriesOf = (
  versions: readonly PatientData[],
): { entries: AuditEntry[]; last: PatientData } => {
  const entries: AuditEntry[] = [];
  let current = EMPTY_PATIENT_DATA;
  versions.forEach((next, save) => {
    for (const change of changesBetween(current, next)) {
      entries.push({
        auditId: `a${entries.length.toString(16).padStart(7, '0')}-0000-4000-8000-000000000000`,
        attentionId: 'att-1',
        eventId: `e${save.toString(16).padStart(7, '0')}-0000-4000-8000-000000000000`,
        field: change.field,
        previousValue: change.previousValue,
        newValue: change.newValue,
        occurredAt: 1_000 + save,
        offsetMin: -300,
        userId: 'user-1',
        recordedSeq: entries.length + 1,
      });
    }
    current = next;
  });
  return { entries, last: current };
};

describe('P20 · audit replay', () => {
  it('reproduces the final value of every audited field', async () => {
    await fc.assert(
      fc.property(fc.array(patientData, { maxLength: 12 }), (versions) => {
        const { entries, last } = entriesOf(versions);
        expect(replayAudit(entries)).toEqual(auditedValuesOf(last));
      }),
    );
  });

  it('gives the same result for any order of the entries', async () => {
    await fc.assert(
      fc.property(
        fc.array(patientData, { maxLength: 12 }),
        fc.array(fc.integer({ min: 0, max: 1000 }), { minLength: 40, maxLength: 40 }),
        (versions, keys) => {
          const { entries } = entriesOf(versions);
          const shuffled = entries
            .map((item, index) => ({ item, key: keys[index] ?? 0, index }))
            .sort((a, b) => a.key - b.key || a.index - b.index)
            .map(({ item }) => item);
          expect(replayAudit(shuffled)).toEqual(replayAudit(entries));
        },
      ),
    );
  });

  it('writes no entry for a save that changed nothing, and one per field that did change', async () => {
    await fc.assert(
      fc.property(patientData, patientData, (from, to) => {
        const changes = changesBetween(from, to);
        const before = auditedValuesOf(from);
        const after = auditedValuesOf(to);
        expect(changes.length).toBe(
          (before.BIRTH_DATE === after.BIRTH_DATE ? 0 : 1) +
            (before.WEIGHT_KG === after.WEIGHT_KG ? 0 : 1),
        );
        expect(changesBetween(from, from)).toEqual([]);
      }),
    );
  });
});
