/**
 * Tests for the audit of changes of critical data (E-07): which fields changed between two states of
 * the patient data, the canonical value of each field, and the replay of the history (CA-E07.7).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  AUDITED_FIELDS,
  auditedValuesOf,
  changesBetween,
  compareAuditEntries,
  EMPTY_PATIENT_DATA,
  isAuditedField,
  replayAudit,
  type AuditEntry,
  type PatientData,
} from '../../../../src/features/atencion/domain';

const data = (birthDate: string | null, weightTenthsKg: number | null): PatientData => ({
  birthDate,
  weightTenthsKg,
});

const entry = (n: number, over: Partial<AuditEntry> = {}): AuditEntry => ({
  auditId: `a${n.toString(16).padStart(7, '0')}-0000-4000-8000-000000000000`,
  attentionId: 'att-1',
  eventId: `e${n.toString(16).padStart(7, '0')}-0000-4000-8000-000000000000`,
  field: 'WEIGHT_KG',
  previousValue: null,
  newValue: '65.0',
  occurredAt: 1_000 + n,
  offsetMin: -300,
  userId: 'user-1',
  recordedSeq: null,
  ...over,
});

describe('audited fields', () => {
  it('are the date of birth, the weight and (HU-11) the leader, and nothing else', () => {
    expect([...AUDITED_FIELDS]).toEqual(['BIRTH_DATE', 'WEIGHT_KG', 'LEADER']);
    expect(isAuditedField('BIRTH_DATE')).toBe(true);
    expect(isAuditedField('WEIGHT_KG')).toBe(true);
    expect(isAuditedField('LEADER')).toBe(true);
    expect(isAuditedField('NAME')).toBe(false);
    expect(isAuditedField(null)).toBe(false);
  });

  it('writes the date as ISO text and the weight in kg with one decimal and a point', () => {
    expect(auditedValuesOf(data('1994-03-07', 650))).toEqual({
      BIRTH_DATE: '1994-03-07',
      WEIGHT_KG: '65.0',
      LEADER: null,
    });
    expect(auditedValuesOf(data('1994-03-07', 655))).toEqual({
      BIRTH_DATE: '1994-03-07',
      WEIGHT_KG: '65.5',
      LEADER: null,
    });
    expect(auditedValuesOf(data('1994-03-07', 5))).toMatchObject({ WEIGHT_KG: '0.5' });
    expect(auditedValuesOf(EMPTY_PATIENT_DATA)).toEqual({
      BIRTH_DATE: null,
      WEIGHT_KG: null,
      LEADER: null,
    });
  });
});

describe('changesBetween', () => {
  it('audits the first capture with an empty previous value (CA-E07.1)', () => {
    expect(changesBetween(EMPTY_PATIENT_DATA, data('1994-03-07', 655))).toEqual([
      { field: 'BIRTH_DATE', previousValue: null, newValue: '1994-03-07' },
      { field: 'WEIGHT_KG', previousValue: null, newValue: '65.5' },
    ]);
  });

  it('audits only the first capture of the date when there is no weight', () => {
    expect(changesBetween(EMPTY_PATIENT_DATA, data('1994-03-07', null))).toEqual([
      { field: 'BIRTH_DATE', previousValue: null, newValue: '1994-03-07' },
    ]);
  });

  it('gives nothing when the data did not change (D2-04)', () => {
    expect(changesBetween(data('1994-03-07', 655), data('1994-03-07', 655))).toEqual([]);
    expect(changesBetween(EMPTY_PATIENT_DATA, EMPTY_PATIENT_DATA)).toEqual([]);
  });

  it('gives only the field that changed, with the old and the new value', () => {
    expect(changesBetween(data('1994-03-07', 655), data('1994-03-07', 700))).toEqual([
      { field: 'WEIGHT_KG', previousValue: '65.5', newValue: '70.0' },
    ]);
    expect(changesBetween(data('1994-03-07', 655), data('1994-03-08', 655))).toEqual([
      { field: 'BIRTH_DATE', previousValue: '1994-03-07', newValue: '1994-03-08' },
    ]);
  });

  it('audits clearing the weight with an empty new value', () => {
    expect(changesBetween(data('1994-03-07', 655), data('1994-03-07', null))).toEqual([
      { field: 'WEIGHT_KG', previousValue: '65.5', newValue: null },
    ]);
  });

  it('treats 65 and 65,0 as the same weight', () => {
    expect(changesBetween(data('1994-03-07', 650), data('1994-03-07', 650))).toEqual([]);
  });

  it('never gives a change whose previous and new value are the same', () => {
    const samples = [
      EMPTY_PATIENT_DATA,
      data('1994-03-07', 655),
      data('1994-03-07', null),
      data('2000-01-01', 300),
    ];
    for (const from of samples) {
      for (const to of samples) {
        for (const change of changesBetween(from, to)) {
          expect(change.previousValue).not.toBe(change.newValue);
        }
      }
    }
  });
});

describe('replayAudit', () => {
  it('gives the current value of each field from the history (CA-E07.7)', () => {
    const history = [
      entry(1, {
        field: 'BIRTH_DATE',
        previousValue: null,
        newValue: '1994-03-07',
        recordedSeq: 1,
      }),
      entry(2, { field: 'WEIGHT_KG', previousValue: null, newValue: '65.5', recordedSeq: 2 }),
      entry(3, { field: 'WEIGHT_KG', previousValue: '65.5', newValue: '70.0', recordedSeq: 3 }),
    ];
    expect(replayAudit(history)).toEqual({
      BIRTH_DATE: '1994-03-07',
      WEIGHT_KG: '70.0',
      LEADER: null,
    });
  });

  it('is empty without entries', () => {
    expect(replayAudit([])).toEqual({ BIRTH_DATE: null, WEIGHT_KG: null, LEADER: null });
  });

  it('does not depend on the order in which the entries are given', () => {
    const history = [
      entry(1, { field: 'WEIGHT_KG', previousValue: null, newValue: '65.5', recordedSeq: 1 }),
      entry(2, { field: 'WEIGHT_KG', previousValue: '65.5', newValue: null, recordedSeq: 2 }),
      entry(3, { field: 'WEIGHT_KG', previousValue: null, newValue: '80.0', recordedSeq: 3 }),
    ];
    expect(replayAudit([...history].reverse())).toEqual(replayAudit(history));
    expect(replayAudit(history)?.WEIGHT_KG).toBe('80.0');
  });

  it('orders by time and id when there is no local sequence yet', () => {
    const first = entry(1, { previousValue: null, newValue: '65.5', occurredAt: 10 });
    const second = entry(2, { previousValue: '65.5', newValue: '70.0', occurredAt: 20 });
    expect(replayAudit([second, first])?.WEIGHT_KG).toBe('70.0');
    const tie = [entry(5, { occurredAt: 7 }), entry(4, { occurredAt: 7 })];
    expect(tie.sort(compareAuditEntries).map((item) => item.auditId.slice(0, 8))).toEqual([
      'a0000004',
      'a0000005',
    ]);
  });

  it('says null when an entry does not start from the value the previous one left', () => {
    const broken = [
      entry(1, { previousValue: null, newValue: '65.5', recordedSeq: 1 }),
      entry(2, { previousValue: '99.9', newValue: '70.0', recordedSeq: 2 }),
    ];
    expect(replayAudit(broken)).toBeNull();
  });
});
