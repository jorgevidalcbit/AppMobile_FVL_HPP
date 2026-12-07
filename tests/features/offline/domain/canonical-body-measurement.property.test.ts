/**
 * Property tests (PBT-01) for the measurements in the canonical body: P35 normalizing twice gives
 * the same as once; P36 the fingerprint does not depend on the order of the measurements; P37 the
 * canonical text is JSON that carries exactly the normalized body, numbers included.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import { snapshotOfRecords } from '../../../../src/features/atencion/infrastructure/attention-change';
import {
  buildAttentionBody,
  fingerprintOf,
  normalizeAttentionBody,
  serializeCanonical,
} from '../../../../src/features/offline/domain/canonical-body';
import { recordsFor } from '../../../support/attention-fixtures';
import { nodeSha256 } from '../../../support/hpp-contract';
import { completeDraftArbitrary } from '../../../support/measurement-arbitraries';
import { measurementFor } from '../../../support/measurement-fixtures';

const records = recordsFor({ n: 1 });

const measurements = fc
  .array(
    fc.record({
      draft: completeDraftArbitrary,
      minute: fc.integer({ min: 1, max: 600 }),
    }),
    { minLength: 0, maxLength: 8 },
  )
  .map((items) =>
    items.map((item, index) =>
      measurementFor({
        seq: index + 1,
        occurredAt: records.attention.openedAt + item.minute * 60_000,
        draft: item.draft,
      }),
    ),
  );

const snapshotOf = (events: ReturnType<typeof measurementFor>[]) =>
  snapshotOfRecords({
    attention: records.attention,
    stateChanges: [records.stateChange],
    startEvents: [records.startEvent],
    auditEntries: [],
    measurementEvents: events,
    activationEvents: [],
    contactEvents: [],
    treatmentEvents: [],
  });

describe('P35: normalizing is idempotent with measurements', () => {
  it('normalizing twice gives the same body as once', () => {
    fc.assert(
      fc.property(measurements, (events) => {
        const body = buildAttentionBody(snapshotOf(events));
        expect(normalizeAttentionBody(body)).toEqual(body);
      }),
    );
  });
});

describe('P36: the fingerprint does not depend on the order of the measurements', () => {
  it('is the same for the saved order and for the reversed one', async () => {
    await fc.assert(
      fc.asyncProperty(measurements, async (events) => {
        const forward = await fingerprintOf(buildAttentionBody(snapshotOf(events)), nodeSha256);
        const backward = await fingerprintOf(
          buildAttentionBody(snapshotOf([...events].reverse())),
          nodeSha256,
        );
        expect(backward).toBe(forward);
      }),
      { numRuns: 50 },
    );
  });
});

describe('P37: the canonical text carries exactly the body', () => {
  it('parses back to the normalized body, with the same numbers', () => {
    fc.assert(
      fc.property(measurements, (events) => {
        const body = buildAttentionBody(snapshotOf(events));
        expect(JSON.parse(serializeCanonical(body))).toEqual(body);
      }),
    );
  });

  it('has one measurement event per saved measurement and a single detail key per class', () => {
    fc.assert(
      fc.property(measurements, (events) => {
        const body = buildAttentionBody(snapshotOf(events));
        const wire = body.atencion.eventos;
        expect(wire.filter((event) => event.clase === 'HPP_MEDICION')).toHaveLength(events.length);
        for (const event of wire) {
          expect(
            Object.keys(event).includes(event.clase === 'HPP_MEDICION' ? 'medicion' : 'inicio'),
          ).toBe(true);
          expect(
            Object.keys(event).includes(event.clase === 'HPP_MEDICION' ? 'inicio' : 'medicion'),
          ).toBe(false);
        }
      }),
    );
  });
});
