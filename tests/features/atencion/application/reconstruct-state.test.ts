/**
 * Tests for the reconstruction of the state of the rules engine from what is saved (D3-05, F2): the
 * level and the patient data, then every measurement replayed with its own time and data. The state
 * must come out the same whatever the order the measurements were read in, and every measurement the
 * domain admits must be replayable (BR-03.11, BR-03.13).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import type { MotorPort } from '../../../../src/core/motor';
import {
  patientEngineData,
  reconstructState,
} from '../../../../src/features/atencion/application/reconstruct-state';
import type { MeasurementEvent } from '../../../../src/features/atencion/domain';
import { PORT } from '../../../core/motor/support';
import { completeDraftArbitrary } from '../../../support/measurement-arbitraries';
import { completeDraft, measurementFor } from '../../../support/measurement-fixtures';

const BASE = Date.UTC(2026, 11, 4, 3, 30);
const PATIENT = { birthDate: '1994-03-07', weightTenthsKg: 655 };

const at = (seq: number, draft = completeDraft()): MeasurementEvent =>
  measurementFor({ seq, occurredAt: BASE + seq * 60_000, draft });

const rebuild = (measurements: readonly MeasurementEvent[], level: 'LOW' | 'MEDIUM_HIGH' = 'LOW') =>
  reconstructState({ motor: PORT, level, patient: PATIENT, measurements });

describe('patientEngineData', () => {
  it('gives the date as is and the weight in kilograms', () => {
    expect(patientEngineData(PATIENT)).toEqual({ fecha_nacimiento: '1994-03-07', peso: 65.5 });
  });

  it('gives a null weight when it was left empty', () => {
    expect(patientEngineData({ birthDate: '1994-03-07', weightTenthsKg: null })).toEqual({
      fecha_nacimiento: '1994-03-07',
      peso: null,
    });
  });
});

describe('reconstructState', () => {
  it('starts from P-03 with the level and the patient data when nothing was measured', () => {
    const state = rebuild([]);
    expect(state.mediciones).toHaveLength(0);
    expect(state.pantalla).toBe('P-03');
    expect(state.sesion.nivel).toBe('baja');
    expect(state.sesion.hpp_confirmada).toBe(false);
    expect(state.datos).toMatchObject({ fecha_nacimiento: '1994-03-07', peso: 65.5 });
  });

  it.each([
    ['LOW', 'baja'],
    ['MEDIUM_HIGH', 'mediana_alta'],
  ] as const)('maps the level %s to %s', (level, expected) => {
    expect(rebuild([], level).sesion.nivel).toBe(expected);
  });

  it('registers one measurement per saved one', () => {
    expect(rebuild([at(1), at(2), at(3)]).mediciones).toHaveLength(3);
  });

  it('confirms the HPP at the time of the first measurement that confirms it', () => {
    const negative = at(
      1,
      completeDraft({ bleedingMl: 100, systolic: 120, diastolic: 80, heartRate: 70 }),
    );
    const positive = at(
      2,
      completeDraft({ bleedingMl: 1200, systolic: 90, diastolic: 60, heartRate: 120 }),
    );
    const state = rebuild([negative, positive]);
    expect(state.sesion.hpp_confirmada).toBe(true);
    expect(state.sesion.t_confirmacion).toBe(positive.occurredAt);
  });

  it('does not confirm the HPP when no measurement does', () => {
    const state = rebuild([
      at(1, completeDraft({ bleedingMl: 100, systolic: 120, diastolic: 80, heartRate: 70 })),
    ]);
    expect(state.sesion.hpp_confirmada).toBe(false);
  });

  it('gives the same state for the same facts (it is a pure function)', () => {
    const measurements = [at(1), at(2)];
    expect(rebuild(measurements)).toEqual(rebuild(measurements));
  });

  it('does not change what it receives', () => {
    const measurements = Object.freeze([Object.freeze(at(2)), Object.freeze(at(1))]);
    const patient = Object.freeze({ ...PATIENT });
    expect(() =>
      reconstructState({ motor: PORT, level: 'LOW', patient, measurements }),
    ).not.toThrow();
    expect(measurements.map((event) => event.eventId)).toEqual([at(2).eventId, at(1).eventId]);
  });

  it('throws when the rules do not register a saved measurement, instead of inventing a state', () => {
    const forgetful: MotorPort = {
      ...PORT,
      evaluate: (state) => ({ ...PORT.evaluate(state, 'P-04', 'confirmar'), estado: state }),
    };
    expect(() =>
      reconstructState({ motor: forgetful, level: 'LOW', patient: PATIENT, measurements: [at(1)] }),
    ).toThrow(/could not be replayed/);
  });
});

describe('reconstructState · properties', () => {
  // Una permutación determinista a partir de un número: sin depender del orden en que se leyó.
  const permuted = <T>(items: readonly T[], seed: number): T[] => {
    const result = [...items];
    let state = seed + 1;
    for (let index = result.length - 1; index > 0; index -= 1) {
      state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
      const other = state % (index + 1);
      [result[index], result[other]] = [result[other] as T, result[index] as T];
    }
    return result;
  };

  it('replays any saved measurement within the ceilings: one registered per one saved', () => {
    fc.assert(
      fc.property(fc.array(completeDraftArbitrary, { minLength: 1, maxLength: 8 }), (drafts) => {
        const measurements = drafts.map((draft, index) => at(index + 1, draft));
        return rebuild(measurements).mediciones.length === measurements.length;
      }),
    );
  });

  it('gives the same state whatever the order the measurements were read in', () => {
    fc.assert(
      fc.property(
        fc.array(completeDraftArbitrary, { minLength: 1, maxLength: 8 }),
        fc.nat(),
        (drafts, seed) => {
          const measurements = drafts.map((draft, index) => at(index + 1, draft));
          return (
            JSON.stringify(rebuild(measurements)) ===
            JSON.stringify(rebuild(permuted(measurements, seed)))
          );
        },
      ),
    );
  });
});
