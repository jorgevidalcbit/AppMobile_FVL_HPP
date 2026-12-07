/**
 * Tests for the patient-data part of the attention repository over the SQLite double: reading the
 * start chain and the audit, and writing a correction with its audit entries and the new revision
 * as one unit that is all or nothing (HU-02, E-07).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { PatientDataWrite } from '../../../../src/features/atencion/application/ports';
import {
  newStartCorrection,
  type AuditEntry,
  type StartEvent,
} from '../../../../src/features/atencion/domain';
import { recordsFor, setupAttentionStore } from '../../../support/attention-fixtures';

const id = (kind: string, n: number): string =>
  `${kind}${n.toString(16).padStart(7, '0')}-0000-4000-8000-000000000000`;

const writeFor = (
  head: StartEvent,
  n: number,
  data: { birthDate: string | null; weightTenthsKg: number | null },
  options: {
    expectedRevision?: number;
    nextStep?: string | null;
    audits?: readonly AuditEntry[];
  } = {},
): PatientDataWrite => {
  const correction = newStartCorrection({
    eventId: id('f', n),
    head,
    userId: 'user-1',
    occurredAt: 5_000 + n,
    offsetMin: -300,
    ...data,
  });
  const audits: readonly AuditEntry[] = options.audits ?? [
    {
      auditId: id('b', n * 10 + 1),
      attentionId: head.attentionId,
      eventId: correction.eventId,
      field: 'BIRTH_DATE',
      previousValue: head.birthDate,
      newValue: data.birthDate,
      occurredAt: correction.occurredAt,
      offsetMin: -300,
      userId: 'user-1',
      recordedSeq: null,
    },
    {
      auditId: id('b', n * 10 + 2),
      attentionId: head.attentionId,
      eventId: correction.eventId,
      field: 'WEIGHT_KG',
      previousValue: head.weightTenthsKg === null ? null : (head.weightTenthsKg / 10).toFixed(1),
      newValue: data.weightTenthsKg === null ? null : (data.weightTenthsKg / 10).toFixed(1),
      occurredAt: correction.occurredAt,
      offsetMin: -300,
      userId: 'user-1',
      recordedSeq: null,
    },
  ];
  return {
    attentionId: head.attentionId,
    expectedRevision: options.expectedRevision ?? 1,
    nextStep: options.nextStep === undefined ? 'P03' : options.nextStep,
    correction,
    audits,
  };
};

const setup = async () => {
  const s = setupAttentionStore();
  const records = recordsFor({ n: 1, complexity: 'MEDIUM_HIGH' });
  await s.save(records);
  const append = (write: PatientDataWrite) =>
    s.services.unitOfWork.run((tx) => s.repository.appendPatientData(tx, write));
  const count = async (table: string): Promise<number> => {
    const database = await s.services.readDatabase();
    return (
      (await database.first<{ total: number }>(`SELECT COUNT(*) AS total FROM ${table}`))?.total ??
      -1
    );
  };
  return { ...s, records, attentionId: records.attention.attentionId, append, count };
};

describe('start chain and audit reads', () => {
  it('saves a new attention with empty patient data and no audit', async () => {
    const s = await setup();
    const reader = await s.reader();
    const chain = await s.repository.startChainOf(reader, s.attentionId);
    expect(chain).toHaveLength(1);
    expect(chain[0]).toMatchObject({
      complexity: 'MEDIUM_HIGH',
      birthDate: null,
      weightTenthsKg: null,
      recordedSeq: 1,
    });
    expect(await s.repository.auditEntriesOf(reader, s.attentionId)).toEqual([]);
  });

  it('answers empty lists for an attention that is not on the device', async () => {
    const s = await setup();
    const reader = await s.reader();
    expect(await s.repository.startChainOf(reader, 'nada')).toEqual([]);
    expect(await s.repository.auditEntriesOf(reader, 'nada')).toEqual([]);
  });
});

describe('appendPatientData', () => {
  it('writes the correction, its detail, its audit and the new revision and step together', async () => {
    const s = await setup();
    await s.append(
      writeFor(s.records.startEvent, 1, { birthDate: '1994-03-07', weightTenthsKg: 655 }),
    );
    const reader = await s.reader();
    const attention = await s.repository.find(reader, s.attentionId);
    expect(attention).toMatchObject({ localRevision: 2, syncedRevision: 0, currentStep: 'P03' });
    const chain = await s.repository.startChainOf(reader, s.attentionId);
    expect(chain.map((event) => event.birthDate)).toEqual([null, '1994-03-07']);
    expect(chain[1]).toMatchObject({
      correctsEventId: s.records.startEvent.eventId,
      correctionReason: 'DATOS_INICIALES',
      complexity: 'MEDIUM_HIGH',
      weightTenthsKg: 655,
      recordedSeq: 2,
    });
    const audit = await s.repository.auditEntriesOf(reader, s.attentionId);
    expect(audit.map((entry) => [entry.field, entry.previousValue, entry.newValue])).toEqual([
      ['BIRTH_DATE', null, '1994-03-07'],
      ['WEIGHT_KG', null, '65.5'],
    ]);
    expect(
      audit.every((entry) => entry.eventId === chain[1]?.eventId && entry.recordedSeq !== null),
    ).toBe(true);
  });

  it('leaves the original start event as HU-01 saved it', async () => {
    const s = await setup();
    await s.append(
      writeFor(s.records.startEvent, 1, { birthDate: '1994-03-07', weightTenthsKg: 655 }),
    );
    const original = await s.repository.startEventOf(await s.reader(), s.attentionId);
    expect(original).toMatchObject({
      ...s.records.startEvent,
      recordedSeq: 1,
      birthDate: null,
      weightTenthsKg: null,
    });
  });

  it('chains a second correction on the first and keeps the audit in order', async () => {
    const s = await setup();
    await s.append(
      writeFor(s.records.startEvent, 1, { birthDate: '1994-03-07', weightTenthsKg: 655 }),
    );
    const reader = await s.reader();
    const head = (await s.repository.startChainOf(reader, s.attentionId))[1]!;
    await s.append(
      writeFor(
        head,
        2,
        { birthDate: '1994-03-07', weightTenthsKg: 700 },
        {
          expectedRevision: 2,
          audits: [
            {
              auditId: id('b', 21),
              attentionId: s.attentionId,
              eventId: id('f', 2),
              field: 'WEIGHT_KG',
              previousValue: '65.5',
              newValue: '70.0',
              occurredAt: 5_002,
              offsetMin: -300,
              userId: 'user-1',
              recordedSeq: null,
            },
          ],
        },
      ),
    );
    const chain = await s.repository.startChainOf(await s.reader(), s.attentionId);
    expect(chain.map((event) => event.correctionReason)).toEqual([
      null,
      'DATOS_INICIALES',
      'CAMBIO_DE_DATOS',
    ]);
    expect(chain[2]?.correctsEventId).toBe(chain[1]?.eventId);
    const audit = await s.repository.auditEntriesOf(await s.reader(), s.attentionId);
    expect(audit.map((entry) => entry.newValue)).toEqual(['1994-03-07', '65.5', '70.0']);
    expect((await s.repository.find(await s.reader(), s.attentionId))?.localRevision).toBe(3);
  });

  it('keeps the step when the next step is the same one', async () => {
    const s = await setup();
    await s.append(
      writeFor(
        s.records.startEvent,
        1,
        { birthDate: '1994-03-07', weightTenthsKg: null },
        { nextStep: 'P01', audits: [] },
      ),
    );
    expect((await s.repository.find(await s.reader(), s.attentionId))?.currentStep).toBe('P01');
  });

  it('refuses to write over a revision that is not the one that was read, and writes nothing', async () => {
    const s = await setup();
    await expect(
      s.append(
        writeFor(
          s.records.startEvent,
          1,
          { birthDate: '1994-03-07', weightTenthsKg: 655 },
          { expectedRevision: 7 },
        ),
      ),
    ).rejects.toMatchObject({ code: 'storage' });
    expect(await s.count('clinical_event')).toBe(1);
    expect(await s.count('event_start')).toBe(1);
    expect(await s.count('audit_entry')).toBe(0);
    expect((await s.repository.find(await s.reader(), s.attentionId))?.localRevision).toBe(1);
  });

  it('refuses an attention that does not exist', async () => {
    const s = await setup();
    const write = writeFor(s.records.startEvent, 1, {
      birthDate: '1994-03-07',
      weightTenthsKg: 655,
    });
    await expect(s.append({ ...write, attentionId: 'ghost' })).rejects.toMatchObject({
      code: 'storage',
    });
    expect(await s.count('audit_entry')).toBe(0);
  });

  it('rolls everything back if an audit entry is refused (no change without its record)', async () => {
    const s = await setup();
    const good = writeFor(s.records.startEvent, 1, {
      birthDate: '1994-03-07',
      weightTenthsKg: 655,
    });
    const broken: AuditEntry = { ...good.audits[1]!, previousValue: '65.5', newValue: '65.5' };
    await expect(s.append({ ...good, audits: [good.audits[0]!, broken] })).rejects.toMatchObject({
      code: 'storage',
    });
    expect(await s.count('clinical_event')).toBe(1);
    expect(await s.count('event_start')).toBe(1);
    expect(await s.count('audit_entry')).toBe(0);
    const attention = await s.repository.find(await s.reader(), s.attentionId);
    expect(attention).toMatchObject({ localRevision: 1, currentStep: 'P01' });
  });

  it('rolls everything back on a fork: a second correction of the same event', async () => {
    const s = await setup();
    await s.append(
      writeFor(s.records.startEvent, 1, { birthDate: '1994-03-07', weightTenthsKg: 655 }),
    );
    await expect(
      s.append(
        writeFor(
          s.records.startEvent,
          2,
          { birthDate: '1995-01-01', weightTenthsKg: 700 },
          { expectedRevision: 2 },
        ),
      ),
    ).rejects.toMatchObject({ code: 'storage' });
    expect(await s.count('clinical_event')).toBe(2);
    expect(await s.count('audit_entry')).toBe(2);
    expect((await s.repository.find(await s.reader(), s.attentionId))?.localRevision).toBe(2);
  });

  it('refuses a repeated audit id with different content and writes nothing', async () => {
    const s = await setup();
    const first = writeFor(s.records.startEvent, 1, {
      birthDate: '1994-03-07',
      weightTenthsKg: 655,
    });
    await s.append(first);
    const head = (await s.repository.startChainOf(await s.reader(), s.attentionId))[1]!;
    const second = writeFor(
      head,
      2,
      { birthDate: '1994-03-07', weightTenthsKg: 700 },
      { expectedRevision: 2 },
    );
    await expect(
      s.append({
        ...second,
        audits: [{ ...second.audits[1]!, auditId: first.audits[0]!.auditId }],
      }),
    ).rejects.toMatchObject({ code: 'storage' });
    expect(await s.count('audit_entry')).toBe(2);
    expect(await s.count('clinical_event')).toBe(2);
  });

  it('deletes the audit with the attention', async () => {
    const s = await setup();
    await s.append(
      writeFor(s.records.startEvent, 1, { birthDate: '1994-03-07', weightTenthsKg: 655 }),
    );
    const database = await s.services.readDatabase();
    await database.run('DELETE FROM attention WHERE attention_id = ?', [s.attentionId]);
    expect(await s.count('audit_entry')).toBe(0);
    expect(await s.count('event_start')).toBe(0);
  });

  it('keeps the audit of one attention away from the reads of another', async () => {
    const s = await setup();
    const other = recordsFor({ n: 2 });
    await s.save(other);
    await s.append(
      writeFor(s.records.startEvent, 1, { birthDate: '1994-03-07', weightTenthsKg: 655 }),
    );
    expect(
      await s.repository.auditEntriesOf(await s.reader(), other.attention.attentionId),
    ).toEqual([]);
    expect(
      await s.repository.startChainOf(await s.reader(), other.attention.attentionId),
    ).toHaveLength(1);
  });
});
