/**
 * Properties of the engine (E-08, CA-E08.8; P27, P28 and P29 of NFR Requirements): it is
 * deterministic, evaluating does not change its input, and the calculated stage never decreases when
 * the volume or the IC grows with everything else fixed. `fast-check` runs 100 cases locally and
 * 1.000 in CI with a recorded seed (`tests/setup/fast-check.setup.ts`).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import { derived, evaluation, freshState, PORT } from './support';

type Inputs = {
  readonly volumen_sangrado: number;
  readonly tiempo_sangrado: string;
  readonly tas: number;
  readonly tad: number;
  readonly fc: number;
  readonly tono_uterino_anormal: boolean;
};

// Una evaluación válida de P-03: TAD siempre menor que TAS.
const inputs = fc
  .record({
    volumen_sangrado: fc.integer({ min: 0, max: 3000 }),
    tiempo_sangrado: fc.constantFrom('menos_2h', '2h_o_mas'),
    tas: fc.integer({ min: 50, max: 250 }),
    tad: fc.integer({ min: 20, max: 150 }),
    fc: fc.integer({ min: 30, max: 220 }),
    tono_uterino_anormal: fc.boolean(),
  })
  .map((data): Inputs => ({ ...data, tad: Math.min(data.tad, data.tas - 1) }));

const options = { registrarHistorial: false };
const stageOf = (data: Inputs): number => {
  const stage = derived(evaluation({ ...data })).estadio_calculado;
  return typeof stage === 'number' ? stage : 0;
};

describe('determinism (P27, CA-E08.8)', () => {
  it('the same input gives the same output', () => {
    fc.assert(
      fc.property(inputs, (data) => {
        const first = PORT.evaluate(freshState({ ...data }), 'P-04', 'confirmar', options);
        const second = PORT.evaluate(freshState({ ...data }), 'P-04', 'confirmar', options);
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
      }),
    );
  });

  it('a volume of 500 mL or more with less than 2 hours is always a positive diagnosis (criterion A, CA-04.13)', () => {
    fc.assert(
      fc.property(inputs, fc.integer({ min: 500, max: 3000 }), (data, volume) => {
        const result = PORT.evaluate(
          freshState({ ...data, volumen_sangrado: volume, tiempo_sangrado: 'menos_2h' }),
          'P-04',
          'confirmar',
          options,
        );
        expect(result.estado.sesion.hpp_confirmada).toBe(true);
      }),
    );
  });
});

describe('evaluating does not change the input (P28, CA-E08.8)', () => {
  it.each([
    ['P-03', 'revisar_confirmar'],
    ['P-04', 'confirmar'],
    ['P-03', 'mostrar'],
  ])('%s / %s leaves the state it received untouched', (screen, action) => {
    fc.assert(
      fc.property(inputs, (data) => {
        const state = freshState({ ...data });
        const before = JSON.stringify(state);
        PORT.evaluate(state, screen, action, options);
        expect(JSON.stringify(state)).toBe(before);
      }),
    );
  });
});

describe('the calculated stage does not decrease (P29, CA-E08.8)', () => {
  it('when the volume grows with everything else fixed', () => {
    fc.assert(
      fc.property(inputs, fc.integer({ min: 0, max: 3000 }), (data, other) => {
        const low = Math.min(data.volumen_sangrado, other);
        const high = Math.max(data.volumen_sangrado, other);
        expect(stageOf({ ...data, volumen_sangrado: high })).toBeGreaterThanOrEqual(
          stageOf({ ...data, volumen_sangrado: low }),
        );
      }),
    );
  });

  it('when the IC grows (higher heart rate) with everything else fixed', () => {
    fc.assert(
      fc.property(inputs, fc.integer({ min: 30, max: 220 }), (data, other) => {
        const low = Math.min(data.fc, other);
        const high = Math.max(data.fc, other);
        expect(stageOf({ ...data, fc: high })).toBeGreaterThanOrEqual(
          stageOf({ ...data, fc: low }),
        );
      }),
    );
  });

  it('when the IC grows (lower systolic pressure) with everything else fixed', () => {
    fc.assert(
      fc.property(inputs, fc.integer({ min: 50, max: 250 }), (data, other) => {
        const high = Math.max(data.tas, other);
        const low = Math.min(data.tas, other);
        // TAD debe seguir siendo menor que la TAS más baja para que la evaluación sea válida.
        const tad = Math.min(data.tad, low - 1);
        expect(stageOf({ ...data, tas: low, tad })).toBeGreaterThanOrEqual(
          stageOf({ ...data, tas: high, tad }),
        );
      }),
    );
  });
});
