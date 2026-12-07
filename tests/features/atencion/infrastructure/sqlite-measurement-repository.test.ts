/**
 * Tests for the measurement part of the attention repository over the SQLite double: reading the
 * measurements of an attention and writing one with the new revision as a unit that is all or
 * nothing (HU-03, CA-03.12), plus P34: what is written is what is read, for any evaluation.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import type { MeasurementWrite } from '../../../../src/features/atencion/application/ports';
import { MAX_MEASUREMENTS, type MeasurementEvent } from '../../../../src/features/atencion/domain';
import { recordsFor, setupAttentionStore } from '../../../support/attention-fixtures';
import { completeDraftArbitrary } from '../../../support/measurement-arbitraries';
import { completeDraft, measurementFor, minimalDraft } from '../../../support/measurement-fixtures';

const setup = async () => {
  const s = setupAttentionStore();
  const records = recordsFor({ n: 1 });
  await s.save(records);
  const write = (
    measurement: MeasurementEvent,
    options: { expectedRevision?: number; nextStep?: string | null } = {},
  ): MeasurementWrite => ({
    attentionId: measurement.attentionId,
    expectedRevision: options.expectedRevision ?? 1,
    nextStep: options.nextStep === undefined ? 'P05' : options.nextStep,
    measurement,
  });
  const append = (input: MeasurementWrite) =>
    s.services.unitOfWork.run((tx) => s.repository.appendMeasurement(tx, input));
  const count = async (table: string): Promise<number> => {
    const database = await s.services.readDatabase();
    return (
      (await database.first<{ total: number }>(`SELECT COUNT(*) AS total FROM ${table}`))?.total ??
      -1
    );
  };
  return { ...s, records, attentionId: records.attention.attentionId, write, append, count };
};

describe('measurementsOf', () => {
  it('answers an empty list for a new attention and for one that is not on the device', async () => {
    const s = await setup();
    const reader = await s.reader();
    expect(await s.repository.measurementsOf(reader, s.attentionId)).toEqual([]);
    expect(await s.repository.measurementsOf(reader, 'nada')).toEqual([]);
  });

  it('does not mix the measurements of two attentions', async () => {
    const s = await setup();
    const other = recordsFor({ n: 2 });
    await s.save(other);
    await s.append(s.write(measurementFor({ attentionN: 1, seq: 1 })));
    await s.append(s.write(measurementFor({ attentionN: 2, seq: 1 }), { expectedRevision: 1 }));
    const reader = await s.reader();
    const first = await s.repository.measurementsOf(reader, s.attentionId);
    const second = await s.repository.measurementsOf(reader, other.attention.attentionId);
    expect(first.map((event) => event.attentionId)).toEqual([s.attentionId]);
    expect(second.map((event) => event.attentionId)).toEqual([other.attention.attentionId]);
  });

  it('returns them in the order they were saved, not by time', async () => {
    const s = await setup();
    await s.append(s.write(measurementFor({ seq: 1, occurredAt: 9_000 }), { expectedRevision: 1 }));
    await s.append(s.write(measurementFor({ seq: 2, occurredAt: 3_000 }), { expectedRevision: 2 }));
    await s.append(s.write(measurementFor({ seq: 3, occurredAt: 6_000 }), { expectedRevision: 3 }));
    const events = await s.repository.measurementsOf(await s.reader(), s.attentionId);
    expect(events.map((event) => event.occurredAt)).toEqual([9_000, 3_000, 6_000]);
    expect(events.map((event) => event.recordedSeq)).toEqual([2, 3, 4]);
  });
});

describe('appendMeasurement', () => {
  it('writes the event, its detail, the new revision and the step together', async () => {
    const s = await setup();
    const measurement = measurementFor();
    await s.append(s.write(measurement));
    const reader = await s.reader();
    const attention = await s.repository.find(reader, s.attentionId);
    expect(attention).toMatchObject({ localRevision: 2, syncedRevision: 0, currentStep: 'P05' });
    const [saved] = await s.repository.measurementsOf(reader, s.attentionId);
    expect(saved).toEqual({ ...measurement, recordedSeq: 2 });
    expect(await s.count('clinical_event')).toBe(2);
    expect(await s.count('event_measurement')).toBe(1);
  });

  it('does not touch the start event or its chain', async () => {
    const s = await setup();
    await s.append(s.write(measurementFor()));
    const reader = await s.reader();
    const chain = await s.repository.startChainOf(reader, s.attentionId);
    expect(chain).toHaveLength(1);
    expect(chain[0]).toMatchObject({ ...s.records.startEvent, recordedSeq: 1 });
  });

  it('keeps the current step when the caller does not change it', async () => {
    const s = await setup();
    await s.append(s.write(measurementFor(), { nextStep: 'P01' }));
    expect(await s.repository.find(await s.reader(), s.attentionId)).toMatchObject({
      currentStep: 'P01',
    });
  });

  it('writes nothing when the attention changed since it was read (optimistic control)', async () => {
    const s = await setup();
    await expect(
      s.append(s.write(measurementFor(), { expectedRevision: 7 })),
    ).rejects.toMatchObject({
      code: 'storage',
    });
    expect(await s.count('clinical_event')).toBe(1);
    expect(await s.count('event_measurement')).toBe(0);
    expect(await s.repository.find(await s.reader(), s.attentionId)).toMatchObject({
      localRevision: 1,
      currentStep: 'P01',
    });
  });

  it('writes nothing when the attention does not exist', async () => {
    const s = await setup();
    const ghost = measurementFor({ attentionN: 9 });
    await expect(s.append(s.write(ghost))).rejects.toMatchObject({ code: 'storage' });
    expect(await s.count('event_measurement')).toBe(0);
  });

  it('refuses a measurement that belongs to another attention', async () => {
    const s = await setup();
    const foreign = measurementFor({ attentionN: 2 });
    await expect(
      s.append({ ...s.write(foreign), attentionId: s.attentionId }),
    ).rejects.toMatchObject({ code: 'invalid-input' });
    expect(await s.count('event_measurement')).toBe(0);
    expect(await s.repository.find(await s.reader(), s.attentionId)).toMatchObject({
      localRevision: 1,
    });
  });

  it('rolls back the revision when the detail is refused after the event was written', async () => {
    const s = await setup();
    // Un evento con el mismo identificador falla en la base: ni revisión ni filas nuevas.
    await s.append(s.write(measurementFor({ seq: 1 })));
    await expect(
      s.append(s.write(measurementFor({ seq: 1 }), { expectedRevision: 2 })),
    ).rejects.toThrow();
    expect(await s.count('event_measurement')).toBe(1);
    expect(await s.repository.find(await s.reader(), s.attentionId)).toMatchObject({
      localRevision: 2,
    });
  });

  it('rolls back everything when the ceiling of the database refuses the detail', async () => {
    const s = await setup();
    const invalid = measurementFor({ draft: completeDraft({ systolic: 301 }) });
    await expect(s.append(s.write(invalid))).rejects.toThrow();
    expect(await s.count('clinical_event')).toBe(1);
    expect(await s.count('event_measurement')).toBe(0);
    expect(await s.repository.find(await s.reader(), s.attentionId)).toMatchObject({
      localRevision: 1,
    });
  });

  it('admits 200 measurements and refuses the 201st without leaving anything behind', async () => {
    const s = await setup();
    for (let seq = 1; seq <= MAX_MEASUREMENTS; seq += 1) {
      await s.append(s.write(measurementFor({ seq }), { expectedRevision: seq }));
    }
    const events = await s.repository.measurementsOf(await s.reader(), s.attentionId);
    expect(events).toHaveLength(MAX_MEASUREMENTS);
    await expect(
      s.append(
        s.write(measurementFor({ seq: MAX_MEASUREMENTS + 1 }), {
          expectedRevision: MAX_MEASUREMENTS + 1,
        }),
      ),
    ).rejects.toMatchObject({ code: 'storage' });
    expect(await s.count('event_measurement')).toBe(MAX_MEASUREMENTS);
    expect(await s.repository.find(await s.reader(), s.attentionId)).toMatchObject({
      localRevision: MAX_MEASUREMENTS + 1,
    });
  });

  it('stores the optional fields as empty and reads them back as null', async () => {
    const s = await setup();
    await s.append(s.write(measurementFor({ draft: minimalDraft() })));
    const [saved] = await s.repository.measurementsOf(await s.reader(), s.attentionId);
    expect(saved).toMatchObject({
      bleedingMl: 0,
      method: null,
      bleedingTime: 'TWO_HOURS_OR_MORE',
      abnormalUterineTone: null,
      temperatureTenthsC: null,
      consciousness: null,
      skinColor: null,
      capillaryRefill: null,
      hemoglobinState: null,
      hemoglobinTenthsGdl: null,
      collapseOrCoagulopathy: null,
    });
  });

  it('keeps a false answer apart from no answer', async () => {
    const s = await setup();
    await s.append(
      s.write(
        measurementFor({
          draft: completeDraft({ abnormalUterineTone: false, collapseOrCoagulopathy: true }),
        }),
      ),
    );
    const [saved] = await s.repository.measurementsOf(await s.reader(), s.attentionId);
    expect(saved?.abnormalUterineTone).toBe(false);
    expect(saved?.collapseOrCoagulopathy).toBe(true);
  });

  it('does not write identity or any text of the person: the detail holds numbers and options only', async () => {
    const s = await setup();
    await s.append(s.write(measurementFor()));
    const database = await s.services.readDatabase();
    const row = await database.first<Record<string, unknown>>('SELECT * FROM event_measurement');
    const texts = Object.entries(row ?? {}).filter(([, value]) => typeof value === 'string');
    expect(texts.map(([key]) => key).sort()).toEqual(
      [
        'event_id',
        'method',
        'bleeding_time',
        'consciousness',
        'skin_color',
        'capillary_refill',
        'hemoglobin_state',
        'rules_version',
      ].sort(),
    );
  });
});

describe('P34: what is written is what is read, for any evaluation', () => {
  it('reads back exactly the event that was saved', async () => {
    await fc.assert(
      fc.asyncProperty(completeDraftArbitrary, async (typed) => {
        const s = await setup();
        const measurement = measurementFor({ draft: typed });
        await s.append(s.write(measurement));
        const [saved] = await s.repository.measurementsOf(await s.reader(), s.attentionId);
        expect(saved).toEqual({ ...measurement, recordedSeq: 2 });
      }),
      { numRuns: 25 },
    );
  });
});
