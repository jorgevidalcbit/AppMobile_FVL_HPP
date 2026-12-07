/**
 * Tests for the pending operation prepared for a new attention: its canonical body, the fingerprint
 * that the server recomputes, and the absence of identity of the patient.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { createHash } from 'node:crypto';

import {
  createChangePreparer,
  snapshotOf,
} from '../../../../src/features/atencion/infrastructure/attention-change';
import { serializeCanonical } from '../../../../src/features/offline/domain/canonical-body';
import { recordsFor } from '../../../support/attention-fixtures';

const hasher = { hex: async (text: string) => createHash('sha256').update(text).digest('hex') };

describe('createChangePreparer', () => {
  it('prepares a create operation of the hpp-attention entity at revision 1', async () => {
    const records = recordsFor({ n: 1, complexity: 'MEDIUM_HIGH' });
    const change = await createChangePreparer(hasher)(records);
    expect(change).toMatchObject({
      entity: 'hpp-attention',
      attentionId: records.attention.attentionId,
      operation: 'create',
      payloadRevision: 1,
    });
  });

  it('has a body with the server names, the level and one state', async () => {
    const records = recordsFor({ n: 1, complexity: 'LOW' });
    const change = await createChangePreparer(hasher)(records);
    expect(change.payload).toMatchObject({
      atencion: {
        episodioId: records.attention.attentionId,
        visitaId: records.attention.visitId,
        cerradoEn: null,
        pasoActual: 'P01',
        estados: [{ orden: 1, estado: 'ABIERTA' }],
        eventos: [{ clase: 'HPP_INICIO', inicio: { complejidad: 'BAJA' } }],
      },
    });
  });

  it('says MEDIANA_ALTA for a medium or high complexity hospital', async () => {
    const change = await createChangePreparer(hasher)(
      recordsFor({ n: 2, complexity: 'MEDIUM_HIGH' }),
    );
    expect(JSON.stringify(change.payload)).toContain('"complejidad":"MEDIANA_ALTA"');
  });

  it('fingerprints the canonical text of the body, the same text the server hashes', async () => {
    const change = await createChangePreparer(hasher)(recordsFor({ n: 3 }));
    const expected = createHash('sha256')
      .update(serializeCanonical(change.payload as Parameters<typeof serializeCanonical>[0]))
      .digest('hex');
    expect(change.fingerprint).toBe(expected);
  });

  it('gives the same fingerprint for the same records and another for another level', async () => {
    const prepare = createChangePreparer(hasher);
    const low = await prepare(recordsFor({ n: 4, complexity: 'LOW' }));
    expect((await prepare(recordsFor({ n: 4, complexity: 'LOW' }))).fingerprint).toBe(
      low.fingerprint,
    );
    expect((await prepare(recordsFor({ n: 4, complexity: 'MEDIUM_HIGH' }))).fingerprint).not.toBe(
      low.fingerprint,
    );
  });

  it('carries nothing that identifies the patient or the user', async () => {
    const change = await createChangePreparer(hasher)(
      recordsFor({ n: 5, userId: 'correo@ejemplo.org' }),
    );
    const text = JSON.stringify(change);
    expect(text).not.toMatch(/correo@ejemplo|nombre|documento|tel[eé]fono|paciente/i);
  });
});

describe('snapshotOf', () => {
  it('copies the start of the attention as it was saved', () => {
    const records = recordsFor({ n: 6, openedAt: 5_000, complexity: 'LOW' });
    const snapshot = snapshotOf(records);
    expect(snapshot).toMatchObject({
      attentionId: records.attention.attentionId,
      openedAt: 5_000,
      closedAt: null,
      currentStep: 'P01',
    });
    expect(snapshot.states).toHaveLength(1);
    expect(snapshot.startEvents).toHaveLength(1);
    expect(snapshot.startEvents[0]).toMatchObject({ complexity: 'LOW', occurredAt: 5_000 });
  });
});
