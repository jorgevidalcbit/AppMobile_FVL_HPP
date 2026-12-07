/**
 * Tests for starting an attention (F2, HU-01): no level creates nothing, a level saves the four
 * records and the pending operation in one transaction, with or without network, and the sync pass
 * is asked only after the commit (CA-01.2, CA-01.5, CA-01.6, CA-01.7).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import type { Tx, UnitOfWork } from '../../../../src/core/database/unit-of-work';
import { createClock } from '../../../../src/core/runtime/clock';
import { createSha256, UUID_V4_PATTERN } from '../../../../src/core/runtime';
import { createAttentionService } from '../../../../src/features/atencion/application/attention-service';
import type {
  AttentionChange,
  NewAttentionRecords,
} from '../../../../src/features/atencion/application/ports';
import { attentionCodeOf, ATTENTION_CODE_PATTERN } from '../../../../src/features/atencion/domain';
import { createChangePreparer } from '../../../../src/features/atencion/infrastructure/attention-change';
import { createSqliteAttentionRepository } from '../../../../src/features/atencion/infrastructure/sqlite-attention-repository';
import { createTestOffline } from '../../../support/offline-fakes';

const NOW = Date.UTC(2026, 11, 4, 3, 15);
const OFFSET = -300;
const USER = 'user-1';

const uuidSource = (): (() => string) => {
  let next = 0;
  return () => {
    next += 1;
    return `${next.toString(16).padStart(8, '0')}-0000-4000-8000-000000000000`;
  };
};

const hasher = createSha256();

// Espía mínimo: cuenta cuántas veces se llamó.
const spy = () => {
  const state = { calls: 0 };
  return {
    state,
    fn: () => {
      state.calls += 1;
    },
  };
};

// Composición con SQL real (node:sqlite) y la cola de la feature offline.
const setup = (options: { readonly recordFails?: boolean; readonly now?: () => number } = {}) => {
  const offline = createTestOffline();
  const repository = createSqliteAttentionRepository();
  const events: string[] = [];
  const service = createAttentionService({
    unitOfWork: offline.services.unitOfWork,
    repository,
    prepareChange: createChangePreparer(hasher),
    recordChange: async (tx, change) => {
      events.push('record');
      if (options.recordFails) {
        throw new Error('falla al encolar');
      }
      return offline.services.recordChange(tx, change);
    },
    ids: { uuid: uuidSource() },
    clock: createClock(options.now ?? (() => NOW), () => OFFSET),
  });
  const count = async (table: string): Promise<number> => {
    const database = await offline.services.readDatabase();
    const row = await database.first<{ total: number }>(`SELECT COUNT(*) AS total FROM ${table}`);
    return row?.total ?? -1;
  };
  return { ...offline, repository, service, events, count };
};

const TABLES = [
  'attention',
  'visit_state_change',
  'clinical_event',
  'event_start',
  'outbox',
] as const;

describe('AttentionService.start without a level (CA-01.2)', () => {
  it.each([null, undefined, '', 'BAJA', 'low', 0, {}])(
    'answers NIVEL_REQUERIDO for %p and creates nothing',
    async (level) => {
      const s = setup();
      const afterSave = spy();
      expect(await s.service.start({ level, userId: USER }, afterSave.fn)).toEqual({
        ok: false,
        error: 'NIVEL_REQUERIDO',
      });
      for (const table of TABLES) {
        expect([table, await s.count(table)]).toEqual([table, 0]);
      }
      expect(afterSave.state.calls).toBe(0);
      expect(s.events).toEqual([]);
    },
  );
});

describe('AttentionService.start with a level', () => {
  it.each(['LOW', 'MEDIUM_HIGH'] as const)(
    'saves the attention of a %s hospital (CA-01.5)',
    async (level) => {
      const s = setup();
      const result = await s.service.start({ level, userId: USER });
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      const reader = await s.services.reader();
      const attention = await s.repository.find(reader, result.attentionId);
      expect(attention).toMatchObject({
        userId: USER,
        openedAt: NOW,
        openedOffsetMin: OFFSET,
        visitState: 'OPEN',
        currentStep: 'P01',
        localRevision: 1,
        syncedRevision: 0,
        serverVersion: null,
        closedAt: null,
      });
      expect(await s.repository.startEventOf(reader, result.attentionId)).toMatchObject({
        class: 'HPP_INICIO',
        complexity: level,
        occurredAt: NOW,
        offsetMin: OFFSET,
        userId: USER,
      });
      expect(await s.repository.stateChangesOf(reader, result.attentionId)).toEqual([
        expect.objectContaining({ ord: 1, state: 'OPEN', occurredAt: NOW, offsetMin: OFFSET }),
      ]);
    },
  );

  it('returns the attention code, derived from the id, with no identity of the patient', async () => {
    const s = setup();
    const result = await s.service.start({ level: 'LOW', userId: USER });
    if (!result.ok) throw new Error('should start');
    expect(result.code).toBe(attentionCodeOf(result.attentionId));
    expect(result.code).toMatch(ATTENTION_CODE_PATTERN);
  });

  it('generates four different UUID v4 identifiers on the device', async () => {
    const s = setup();
    const result = await s.service.start({ level: 'LOW', userId: USER });
    if (!result.ok) throw new Error('should start');
    const reader = await s.services.reader();
    const attention = await s.repository.find(reader, result.attentionId);
    const start = await s.repository.startEventOf(reader, result.attentionId);
    const state = (await s.repository.stateChangesOf(reader, result.attentionId))[0];
    const ids = [attention?.attentionId, attention?.visitId, start?.eventId, state?.id];
    expect(new Set(ids).size).toBe(4);
    for (const id of ids) {
      expect(id).toMatch(UUID_V4_PATTERN);
    }
  });

  it('queues one pending create operation with the canonical body in the same transaction (CA-01.7)', async () => {
    const s = setup();
    const result = await s.service.start({ level: 'MEDIUM_HIGH', userId: USER });
    if (!result.ok) throw new Error('should start');
    const database = await s.services.readDatabase();
    const rows = await database.all<{
      entity: string;
      operation: string;
      status: string;
      attention_id: string;
      payload_revision: number;
      fingerprint: string;
      attempts: number;
    }>(
      'SELECT entity, operation, status, attention_id, payload_revision, fingerprint, attempts FROM outbox',
    );
    expect(rows).toEqual([
      {
        entity: 'hpp-attention',
        operation: 'create',
        status: 'pending',
        attention_id: result.attentionId,
        payload_revision: 1,
        fingerprint: expect.stringMatching(/^[0-9a-f]{64}$/),
        attempts: 0,
      },
    ]);
    expect(await s.services.countPending()).toBe(1);
  });

  it('works the same without network: the service never touches the network', async () => {
    const s = setup();
    // No hay transporte ni sesión en esta composición: si el servicio los necesitara, fallaría.
    const result = await s.service.start({ level: 'LOW', userId: USER });
    expect(result.ok).toBe(true);
    expect(await s.count('attention')).toBe(1);
    expect(await s.count('outbox')).toBe(1);
  });

  it('lets two attentions be started one after the other, each with its own operation', async () => {
    const s = setup();
    const first = await s.service.start({ level: 'LOW', userId: USER });
    const second = await s.service.start({ level: 'MEDIUM_HIGH', userId: USER });
    if (!first.ok || !second.ok) throw new Error('should start');
    expect(first.attentionId).not.toBe(second.attentionId);
    expect(await s.count('attention')).toBe(2);
    expect(await s.count('outbox')).toBe(2);
  });

  it('has no way to change the level afterwards (CA-01.6): the service only starts', () => {
    const s = setup();
    expect(Object.keys(s.service)).toEqual(['start']);
  });

  it('refuses to create an attention for no user', async () => {
    const s = setup();
    await expect(s.service.start({ level: 'LOW', userId: '  ' })).rejects.toMatchObject({
      code: 'invalid-input',
    });
    expect(await s.count('attention')).toBe(0);
  });
});

describe('AttentionService.start: all or nothing (BR-DB-01)', () => {
  it('leaves no record at all when the pending operation cannot be saved', async () => {
    const s = setup({ recordFails: true });
    const afterSave = spy();
    await expect(
      s.service.start({ level: 'LOW', userId: USER }, afterSave.fn),
    ).rejects.toMatchObject({ code: 'storage' });
    for (const table of TABLES) {
      expect([table, await s.count(table)]).toEqual([table, 0]);
    }
    expect(afterSave.state.calls).toBe(0);
  });

  it('can be retried after a failed save', async () => {
    const offline = createTestOffline();
    let fail = true;
    const service = createAttentionService({
      unitOfWork: offline.services.unitOfWork,
      repository: createSqliteAttentionRepository(),
      prepareChange: createChangePreparer(hasher),
      recordChange: async (tx, change) => {
        if (fail) {
          throw new Error('database or disk is full');
        }
        return offline.services.recordChange(tx, change);
      },
      ids: { uuid: uuidSource() },
      clock: createClock(
        () => NOW,
        () => OFFSET,
      ),
    });
    await expect(service.start({ level: 'LOW', userId: USER })).rejects.toMatchObject({
      code: 'storage-full',
    });
    fail = false;
    const result = await service.start({ level: 'LOW', userId: USER });
    expect(result.ok).toBe(true);
    expect(await offline.services.countPending()).toBe(1);
  });

  it('keeps every table empty or complete, never half-written (property)', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.boolean(),
        fc.constantFrom('LOW', 'MEDIUM_HIGH'),
        async (fails, level) => {
          const s = setup({ recordFails: fails });
          await s.service.start({ level, userId: USER }).catch(() => undefined);
          const expected = fails ? 0 : 1;
          for (const table of TABLES) {
            expect([table, await s.count(table)]).toEqual([table, expected]);
          }
        },
      ),
      { numRuns: 20 },
    );
  });
});

describe('AttentionService.start: the sync pass after the save', () => {
  it('asks for it once, after the commit', async () => {
    const s = setup();
    const seen: number[] = [];
    const result = await s.service.start({ level: 'LOW', userId: USER }, () => {
      // Lo que ve el envío en este momento: la atención y su operación ya están guardadas.
      void s.count('outbox').then((total) => seen.push(total));
    });
    expect(result.ok).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(seen).toEqual([1]);
  });

  it('is called exactly once per start', async () => {
    const s = setup();
    const afterSave = spy();
    await s.service.start({ level: 'LOW', userId: USER }, afterSave.fn);
    expect(afterSave.state.calls).toBe(1);
  });

  it('does not undo the save when asking for the pass fails', async () => {
    const s = setup();
    const result = await s.service.start({ level: 'LOW', userId: USER }, () => {
      throw new Error('no hay sesión');
    });
    expect(result.ok).toBe(true);
    expect(await s.count('attention')).toBe(1);
  });

  it('works without a trigger', async () => {
    const s = setup();
    expect((await s.service.start({ level: 'LOW', userId: USER })).ok).toBe(true);
  });
});

describe('AttentionService.start with fakes of the transaction', () => {
  it('prepares the operation before opening the transaction and records it inside', async () => {
    const calls: string[] = [];
    const tx = {} as Tx;
    const unitOfWork: UnitOfWork = {
      run: async (work) => {
        calls.push('open');
        const value = await work(tx);
        calls.push('commit');
        return value;
      },
    };
    const change: AttentionChange = {
      entity: 'hpp-attention',
      attentionId: 'x',
      operation: 'create',
      payload: {},
      payloadRevision: 1,
      fingerprint: 'f',
    };
    const insertNew = async (_tx: Tx, _records: NewAttentionRecords): Promise<void> => {
      calls.push('insert');
    };
    const service = createAttentionService({
      unitOfWork,
      repository: { insertNew },
      prepareChange: async () => {
        calls.push('prepare');
        return change;
      },
      recordChange: async (received, given) => {
        expect(received).toBe(tx);
        expect(given).toBe(change);
        calls.push('record');
      },
      ids: { uuid: uuidSource() },
      clock: createClock(
        () => NOW,
        () => OFFSET,
      ),
    });
    await service.start({ level: 'LOW', userId: USER }, () => calls.push('after'));
    expect(calls).toEqual(['prepare', 'open', 'insert', 'record', 'commit', 'after']);
  });
});
