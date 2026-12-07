/**
 * State-machine property test of the sync queue (PBT-01, RNF-07, I-O1): under
 * any interleaving of saves, sends that succeed, lose the answer, fail
 * temporarily, are rejected or are refused for the session, retries, time
 * passing and edits from another device, the queue keeps its cardinality per
 * attention, the confirmed revision never passes the local one, the server
 * version the app knows never goes back, nothing applied twice, no false conflict
 * without an edit from another device, and — once
 * everything drains with no conflict — the server holds exactly the last local
 * state.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import { setupSync, type SyncSetup } from '../../../support/sync-setup';

type Action =
  | 'save'
  | 'save'
  | 'cycle-ok'
  | 'cycle-ok'
  | 'cycle-network'
  | 'cycle-lose-response'
  | 'cycle-unavailable'
  | 'exhaust'
  | 'cycle-rejected'
  | 'cycle-unauthorized'
  | 'retry-failed'
  | 'advance'
  | 'other-device';

const actions = fc.array(
  fc.constantFrom<Action>(
    'save',
    'save',
    'cycle-ok',
    'cycle-ok',
    'cycle-network',
    'cycle-lose-response',
    'cycle-unavailable',
    'exhaust',
    'cycle-rejected',
    'cycle-unauthorized',
    'retry-failed',
    'advance',
    'other-device',
  ),
  { minLength: 1, maxLength: 24 },
);

const versionNumber = (version: string | null): number =>
  version === null ? 0 : Number(Buffer.from(version, 'base64').readBigUInt64BE());

const countBy = async (s: SyncSetup, where: string): Promise<number> =>
  (
    await s.database.first<{ total: number }>(
      `SELECT COUNT(*) AS total FROM outbox WHERE attention_id = 'a1' AND ${where}`,
    )
  )?.total ?? 0;

const FAULT_OF: Partial<Record<Action, Parameters<SyncSetup['server']['script']>[0]>> = {
  'cycle-network': 'network',
  'cycle-lose-response': 'lose-response',
  'cycle-unavailable': 'unavailable',
  'cycle-rejected': 'rejected',
  'cycle-unauthorized': 'unauthorized',
};

describe('sync queue state machine', () => {
  it('keeps its invariants under any interleaving and drains to the last local state', async () => {
    await fc.assert(
      fc.asyncProperty(actions, async (sequence) => {
        const s = await setupSync();
        let revision = 0;
        let knownVersion = 0;
        let otherDeviceEdits = 0;
        const keysSeen = new Set<string>();

        for (const action of sequence) {
          if (action === 'save') {
            revision += 1;
            await s.save('a1', revision);
          } else if (action === 'retry-failed') {
            await s.retryFailed(null);
          } else if (action === 'advance') {
            s.clock.now += 60_000;
          } else if (action === 'exhaust') {
            // El servidor falla hasta agotar los intentos de la primera operación de la cola.
            for (let attempt = 0; attempt < 3; attempt += 1) {
              s.server.script('unavailable');
              s.clock.now += 60_000;
              await s.cycle();
              s.server.clearFaults();
            }
          } else if (action === 'other-device') {
            s.server.editFromAnotherDevice('a1');
            otherDeviceEdits += 1;
          } else {
            const fault = FAULT_OF[action];
            if (fault) {
              s.server.script(fault);
            }
            await s.cycle();
            s.server.clearFaults();
          }

          // I-O1: a lo sumo una pending, una sending y una failed/conflict (los índices únicos lo imponen).
          expect(await countBy(s, "status = 'pending'")).toBeLessThanOrEqual(1);
          expect(await countBy(s, "status = 'sending'")).toBeLessThanOrEqual(1);
          expect(await countBy(s, "status IN ('failed', 'conflict')")).toBeLessThanOrEqual(1);

          const attention = await s.attention('a1');
          // Una atención abierta nunca se borra y lo local nunca retrocede.
          expect(attention).not.toBeNull();
          expect(attention?.local_revision).toBe(revision === 0 ? 1 : revision);
          expect(attention?.synced_revision ?? 0).toBeLessThanOrEqual(
            attention?.local_revision ?? 0,
          );

          // La versión del servidor que la app conoce solo avanza.
          const version = versionNumber(attention?.server_version ?? null);
          expect(version).toBeGreaterThanOrEqual(knownVersion);
          expect(version).toBeLessThanOrEqual(versionNumber(s.server.versionOf('a1')));
          knownVersion = version;

          // Un conflicto registrado en la atención tiene su operación `conflict` en la cola.
          if (attention?.conflict_server_version !== null || attention?.conflict_summary !== null) {
            expect(await countBy(s, "status = 'conflict'")).toBe(1);
          }

          for (const call of s.server.calls) {
            keysSeen.add(call.key);
          }
          // El servidor nunca aplicó más de lo que se le mandó, ni dos veces la misma llave.
          expect(s.server.appliedCount()).toBeLessThanOrEqual(keysSeen.size);
          // Y nunca tiene más de lo que el usuario guardó.
          expect(s.server.storedAttention('a1')?.eventos.length ?? 0).toBeLessThanOrEqual(revision);
        }

        // Drenado: sin fallos pendientes y con tiempo de sobra, todo lo guardado llega completo.
        for (let round = 0; round < 12; round += 1) {
          s.server.clearFaults();
          await s.retryFailed(null);
          s.clock.now += 100_000;
          await s.cycle();
        }
        const finalAttention = await s.attention('a1');
        if (otherDeviceEdits === 0) {
          // Sin ediciones de otro dispositivo, la app nunca se contradice a sí misma: ningún conflicto falso.
          expect(finalAttention?.conflict_server_version).toBeNull();
          expect(finalAttention?.conflict_summary).toBeNull();
        }
        if (
          finalAttention?.conflict_server_version !== null ||
          finalAttention?.conflict_summary !== null
        ) {
          // Con conflicto no se adopta nada ni se sobrescribe: los datos locales siguen enteros.
          expect(finalAttention?.local_revision).toBe(revision === 0 ? 1 : revision);
          expect(await countBy(s, "status = 'conflict'")).toBe(1);
        } else if (revision > 0) {
          expect(await s.rows('a1')).toEqual([]);
          expect(finalAttention?.synced_revision).toBe(revision);
          // Si otro dispositivo editó después de la última confirmación, la app conoce una versión anterior.
          const known = versionNumber(finalAttention?.server_version ?? null);
          expect(known).toBeLessThanOrEqual(versionNumber(s.server.versionOf('a1')));
          if (otherDeviceEdits === 0) {
            expect(finalAttention?.server_version).toBe(s.server.versionOf('a1'));
          }
          expect(s.server.storedAttention('a1')?.eventos).toHaveLength(revision);
        }
      }),
      { numRuns: 60 },
    );
  });
});
