/**
 * Property tests (PBT-01) for the canonical body: normalizing twice equals
 * normalizing once, the text does not depend on key order or list order, it
 * reads back to the same body, and the same body always gives the same
 * fingerprint.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import fc from 'fast-check';

import {
  canonicalDate,
  fingerprintOf,
  normalizeAttentionBody,
  serializeCanonical,
  toIsoWithOffset,
  type AttentionBody,
  type BodyAudit,
  type BodyEvent,
  type BodyState,
} from '../../../../src/features/offline/domain/canonical-body';
import { nodeSha256 } from '../../../support/hpp-contract';

const OFFSETS = [-300, -210, 0, 60, 330, 345, 840] as const;
const EPOCH = fc.integer({ min: 946_684_800_000, max: 4_102_444_800_000 });
const offset = fc.constantFrom(...OFFSETS);
const date = fc.tuple(EPOCH, offset).map(([epoch, minutes]) => toIsoWithOffset(epoch, minutes));
const text = fc.option(fc.string({ maxLength: 12 }), { nil: null });

const state = (index: number): fc.Arbitrary<BodyState> =>
  fc
    .tuple(
      fc.uuid({ version: 4 }),
      fc.constantFrom('ABIERTA', 'PAUSADA', 'REANUDADA', 'CERRADA'),
      date,
      text,
      fc.option(fc.boolean(), { nil: null }),
    )
    .map(([id, estado, ocurridoEn, motivo, continuaAtencion]) => ({
      id,
      orden: index + 1,
      estado,
      ocurridoEn,
      motivo,
      continuaAtencion,
    }));

const event: fc.Arbitrary<BodyEvent> = fc
  .tuple(fc.uuid({ version: 4 }), date, fc.constantFrom('BAJA', 'MEDIANA_ALTA'))
  .map(([id, sucedidoEn, complejidad]) => ({
    id,
    clase: 'HPP_INICIO',
    sucedidoEn,
    parametroVersionId: null,
    contenidoVersionId: null,
    corrigeEventoId: null,
    motivoCorreccion: null,
    inicio: { complejidad, nacimientoFecha: null, pesoKg: null },
  }));

// Un cambio de dato crítico: lo que cambia es la fecha (`YYYY-MM-DD`) o el peso con un decimal.
const audit: fc.Arbitrary<BodyAudit> = fc
  .tuple(
    fc.uuid({ version: 4 }),
    fc.uuid({ version: 4 }),
    fc.constantFrom('NACIMIENTO_FECHA', 'PESO_KG'),
    fc.option(fc.string({ maxLength: 10 }), { nil: null }),
    fc.option(fc.string({ maxLength: 10 }), { nil: null }),
    date,
  )
  .map(([id, eventoId, campo, valorAnterior, valorNuevo, ocurridoEn]) => ({
    id,
    eventoId,
    campo,
    valorAnterior,
    valorNuevo,
    ocurridoEn,
  }));

const states = fc
  .integer({ min: 1, max: 4 })
  .chain((count) => fc.tuple(...Array.from({ length: count }, (_unused, index) => state(index))));

const body: fc.Arbitrary<AttentionBody> = fc
  .tuple(
    fc.uuid({ version: 4 }),
    fc.uuid({ version: 4 }),
    date,
    fc.option(date, { nil: null }),
    text,
    states,
    fc.array(event, { minLength: 1, maxLength: 4 }),
    fc.array(audit, { maxLength: 4 }),
  )
  .map(([episodioId, visitaId, abiertoEn, cerradoEn, pasoActual, estados, eventos, auditoria]) => ({
    atencion: {
      episodioId,
      visitaId,
      abiertoEn,
      cerradoEn,
      pasoActual,
      estados,
      eventos,
      auditoria,
    },
  }));

// Una permutación se arma con claves aleatorias: se ordena por clave y el resultado es el mismo conjunto.
const permuted = <T>(items: readonly T[], keys: readonly number[]): T[] =>
  items
    .map((item, index) => ({ item, key: keys[index] ?? 0, index }))
    .sort((a, b) => a.key - b.key || a.index - b.index)
    .map(({ item }) => item);

const keysFor = (length: number): fc.Arbitrary<number[]> =>
  fc.array(fc.integer({ min: 0, max: 1_000 }), { minLength: length, maxLength: length });

const reversedKeys = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(reversedKeys);
  }
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value)
        .reverse()
        .map(([key, content]) => [key, reversedKeys(content)]),
    );
  }
  return value;
};

describe('canonical body', () => {
  it('normalizing twice gives the same as normalizing once', async () => {
    await fc.assert(
      fc.property(body, (value) => {
        const once = normalizeAttentionBody(value);
        expect(normalizeAttentionBody(once)).toEqual(once);
      }),
    );
  });

  it('does not depend on the order of the keys', async () => {
    await fc.assert(
      fc.property(body, (value) => {
        expect(serializeCanonical(reversedKeys(value) as AttentionBody)).toBe(
          serializeCanonical(value),
        );
      }),
    );
  });

  it('does not depend on the order of the states, events and audit entries', async () => {
    await fc.assert(
      fc.property(
        body,
        keysFor(4),
        keysFor(4),
        keysFor(4),
        (value, stateKeys, eventKeys, auditKeys) => {
          const shuffled: AttentionBody = {
            atencion: {
              ...value.atencion,
              estados: permuted(value.atencion.estados, stateKeys),
              eventos: permuted(value.atencion.eventos, eventKeys),
              auditoria: permuted(value.atencion.auditoria, auditKeys),
            },
          };
          expect(serializeCanonical(shuffled)).toBe(serializeCanonical(value));
        },
      ),
    );
  });

  it('reads back to the normalized body (round trip)', async () => {
    await fc.assert(
      fc.property(body, (value) => {
        expect(JSON.parse(serializeCanonical(value))).toEqual(normalizeAttentionBody(value));
      }),
    );
  });

  it('gives the same fingerprint for the same body and a different one if a state changes', async () => {
    await fc.assert(
      fc.asyncProperty(body, async (value) => {
        const first = await fingerprintOf(value, nodeSha256);
        expect(await fingerprintOf(normalizeAttentionBody(value), nodeSha256)).toBe(first);
        expect(first).toMatch(/^[0-9a-f]{64}$/);
        const changed: AttentionBody = {
          atencion: { ...value.atencion, pasoActual: `${value.atencion.pasoActual ?? ''}x` },
        };
        expect(await fingerprintOf(changed, nodeSha256)).not.toBe(first);
      }),
    );
  });

  it('writes dates that are already canonical and keep their instant', async () => {
    await fc.assert(
      fc.property(EPOCH, offset, (epoch, minutes) => {
        const iso = toIsoWithOffset(epoch, minutes);
        expect(canonicalDate(iso)).toBe(iso);
        expect(Date.parse(iso)).toBe(epoch);
      }),
    );
  });
});
