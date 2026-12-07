/**
 * Tests for the closing part of the attention repository over the SQLite double (HU-04): the closed
 * attention and its state change are written together with the new revision as a unit that is all or
 * nothing, and nothing is written for an attention that changed meanwhile, that is closed already or
 * with data that would leave it inconsistent.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ClosureWrite } from '../../../../src/features/atencion/application/ports';
import { closureOf, type Attention } from '../../../../src/features/atencion/domain';
import { recordsFor, setupAttentionStore } from '../../../support/attention-fixtures';
import { measurementFor } from '../../../support/measurement-fixtures';

const GHOST_ID = 'a00000ff-0000-4000-8000-000000000000';
const OPENED = 1_000 + 1;
const CLOSE_AT = OPENED + 3_600_000;

const setup = async () => {
  const s = setupAttentionStore();
  const records = recordsFor({ n: 1 });
  await s.save(records);
  const closure = closureOf({
    attention: records.attention,
    stateChanges: [records.stateChange],
    stateId: 'c00000f1-0000-4000-8000-000000000000',
    userId: 'user-1',
    now: CLOSE_AT,
    offsetMin: -300,
  })!;
  const write = (overrides: Partial<ClosureWrite> = {}): ClosureWrite => ({
    attentionId: records.attention.attentionId,
    expectedRevision: records.attention.localRevision,
    closed: closure.attention,
    stateChange: closure.stateChange,
    ...overrides,
  });
  const append = (input: ClosureWrite) =>
    s.services.unitOfWork.run((tx) => s.repository.appendClosure(tx, input));
  const attentionOf = async (id = records.attention.attentionId) =>
    s.repository.find(await s.reader(), id);
  const statesOf = async (id = records.attention.attentionId) =>
    s.repository.stateChangesOf(await s.reader(), id);
  return { ...s, records, closure, write, append, attentionOf, statesOf };
};

describe('appendClosure', () => {
  it('writes the closed attention with the new revision and the state change together', async () => {
    const s = await setup();
    await s.append(s.write());
    expect(await s.attentionOf()).toEqual(s.closure.attention);
    expect(await s.statesOf()).toEqual([s.records.stateChange, s.closure.stateChange]);
  });

  it('keeps the revision already synced, the server version and the rest of the attention', async () => {
    const s = await setup();
    await s.append(s.write());
    const saved = (await s.attentionOf())!;
    expect(saved).toMatchObject({
      visitState: 'CLOSED',
      closedAt: CLOSE_AT,
      closedOffsetMin: -300,
      currentStep: s.closure.attention.currentStep,
      localRevision: s.records.attention.localRevision + 1,
      syncedRevision: s.records.attention.syncedRevision,
      serverVersion: s.records.attention.serverVersion,
      visitId: s.records.attention.visitId,
      openedAt: s.records.attention.openedAt,
    });
  });

  it('keeps the measurements and the events of the attention', async () => {
    const s = await setup();
    await s.services.unitOfWork.run((tx) =>
      s.repository.appendMeasurement(tx, {
        attentionId: s.records.attention.attentionId,
        expectedRevision: 1,
        nextStep: 'P05',
        measurement: measurementFor(),
      }),
    );
    const measurementsNow = async () =>
      s.repository.measurementsOf(await s.reader(), s.records.attention.attentionId);
    const measurements = await measurementsNow();
    const closure = closureOf({
      attention: (await s.attentionOf())!,
      stateChanges: await s.statesOf(),
      stateId: 'c00000f1-0000-4000-8000-000000000000',
      userId: 'user-1',
      now: CLOSE_AT,
      offsetMin: -300,
    })!;
    await s.append({
      attentionId: s.records.attention.attentionId,
      expectedRevision: 2,
      closed: closure.attention,
      stateChange: closure.stateChange,
    });
    expect(await measurementsNow()).toEqual(measurements);
    expect((await s.statesOf()).map((item) => item.ord)).toEqual([1, 2]);
  });

  it('does not touch another attention', async () => {
    const s = await setup();
    const other = recordsFor({ n: 2 });
    await s.save(other);
    await s.append(s.write());
    expect(await s.attentionOf(other.attention.attentionId)).toEqual(other.attention);
    expect(await s.statesOf(other.attention.attentionId)).toEqual([other.stateChange]);
  });

  it('takes the attention out of the open list but still finds it', async () => {
    const s = await setup();
    await s.append(s.write());
    const reader = await s.reader();
    expect(await s.repository.listOpen(reader, 'user-1', 10)).toEqual([]);
    expect(await s.attentionOf()).not.toBeNull();
  });
});

describe('appendClosure · one unit, all or nothing', () => {
  it('leaves the attention open if the state change cannot be written', async () => {
    const s = await setup();
    // El mismo identificador que el estado de apertura: la clave primaria lo rechaza.
    const clash = { ...s.closure.stateChange, id: s.records.stateChange.id };
    await expect(s.append(s.write({ stateChange: clash }))).rejects.toMatchObject({
      code: 'storage',
    });
    expect(await s.attentionOf()).toEqual(s.records.attention);
    expect(await s.statesOf()).toEqual([s.records.stateChange]);
  });

  it('leaves everything as it was if a later step of the same unit fails', async () => {
    const s = await setup();
    await expect(
      s.services.unitOfWork.run(async (tx) => {
        await s.repository.appendClosure(tx, s.write());
        throw new Error('falla posterior');
      }),
    ).rejects.toBeDefined();
    expect(await s.attentionOf()).toEqual(s.records.attention);
    expect(await s.statesOf()).toEqual([s.records.stateChange]);
  });
});

describe('appendClosure · what it refuses', () => {
  it('is a storage error for an attention that changed meanwhile (other revision)', async () => {
    const s = await setup();
    await expect(s.append(s.write({ expectedRevision: 7 }))).rejects.toMatchObject({
      code: 'invalid-input',
    });
    const stale: Attention = { ...s.closure.attention, localRevision: 8 };
    await expect(s.append(s.write({ expectedRevision: 7, closed: stale }))).rejects.toMatchObject({
      code: 'storage',
    });
    expect(await s.attentionOf()).toEqual(s.records.attention);
    expect(await s.statesOf()).toEqual([s.records.stateChange]);
  });

  it('is a storage error for an attention that is not on the device', async () => {
    const s = await setup();
    const ghost: Attention = { ...s.closure.attention, attentionId: GHOST_ID };
    await expect(
      s.append(
        s.write({
          attentionId: ghost.attentionId,
          closed: ghost,
          stateChange: { ...s.closure.stateChange, attentionId: ghost.attentionId },
        }),
      ),
    ).rejects.toMatchObject({ code: 'storage' });
    expect(await s.statesOf()).toEqual([s.records.stateChange]);
  });

  it('is a storage error for an attention that is closed already, and writes nothing more', async () => {
    const s = await setup();
    await s.append(s.write());
    const again = {
      ...s.closure.stateChange,
      id: 'c00000f2-0000-4000-8000-000000000000',
      ord: 3,
    };
    await expect(
      s.append(
        s.write({
          expectedRevision: s.closure.attention.localRevision,
          closed: { ...s.closure.attention, localRevision: s.closure.attention.localRevision + 1 },
          stateChange: again,
        }),
      ),
    ).rejects.toMatchObject({ code: 'storage' });
    expect(await s.statesOf()).toEqual([s.records.stateChange, s.closure.stateChange]);
  });

  type Fixture = Awaited<ReturnType<typeof setup>>;
  const refusals: readonly (readonly [string, (s: Fixture) => Partial<ClosureWrite>])[] = [
    [
      'a state change of another attention',
      (s) => ({ stateChange: { ...s.closure.stateChange, attentionId: GHOST_ID } }),
    ],
    [
      'a state change that is not CLOSED',
      (s) => ({
        stateChange: {
          ...s.closure.stateChange,
          state: 'OPEN',
          reason: null,
          continuesAttention: null,
        },
      }),
    ],
    [
      'an attention that is not closed',
      (s) => ({ closed: { ...s.closure.attention, visitState: 'OPEN' } }),
    ],
    [
      'a revision that is not the next one',
      (s) => ({
        closed: { ...s.closure.attention, localRevision: s.closure.attention.localRevision + 1 },
      }),
    ],
    [
      'a closed attention without the closing time',
      (s) => ({ closed: { ...s.closure.attention, closedAt: null } }),
    ],
    [
      'a closing time before the opening',
      (s) => ({
        closed: { ...s.closure.attention, closedAt: s.records.attention.openedAt - 1 },
      }),
    ],
  ];

  it.each(refusals)('is invalid-input for %s, and writes nothing', async (_title, overrides) => {
    const s = await setup();
    await expect(s.append(s.write(overrides(s)))).rejects.toMatchObject({ code: 'invalid-input' });
    expect(await s.attentionOf()).toEqual(s.records.attention);
    expect(await s.statesOf()).toEqual([s.records.stateChange]);
  });
});
