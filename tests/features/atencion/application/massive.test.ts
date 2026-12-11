/**
 * Tests for the mark of massive hemorrhage (HU-10, CA-10.1 to CA-10.8 and CA-10.12): the mark with a
 * volume or an IC over the limit and at both sides of each limit, the persistence once it is on,
 * the undetermined mark with a missing datum, the notice MSG-13 of the engine by level (and no
 * package of massive transfusion in low complexity) and the property that the mark is on if and
 * only if some measurement is over 2,000 mL or over IC 1.7. The thresholds belong to the engine: the
 * tests only check what it decides.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import { readMassive } from '../../../../src/features/atencion/application/massive';
import { reconstructState } from '../../../../src/features/atencion/application/reconstruct-state';
import type { ComplexityLevel } from '../../../../src/features/atencion/domain';
import { PORT } from '../../../core/motor/support';
import { measurementsOf, PATIENT } from '../../../support/diagnosis-fixtures';

const MSG_13_MEDIUM_HIGH =
  'Hemorragia masiva (sangrado >2.000 mL o IC >1,7). Utilice el protocolo de transfusión masiva de su institución.';
const MSG_13_LOW = 'Remisión urgente e inmediata como urgencia vital al Hospital Padrino.';

// 100/60 y FC 110 dan un IC de 1,10; el volumen y la FC se cambian en cada caso.
const BASE = { systolic: 100, diastolic: 60, heartRate: 110, bleedingMl: 700 };

const massiveOf = (
  drafts: readonly Partial<typeof BASE>[],
  level: ComplexityLevel = 'MEDIUM_HIGH',
) => {
  const state = reconstructState({
    motor: PORT,
    level,
    patient: PATIENT,
    measurements: measurementsOf(drafts.map((draft) => ({ ...BASE, ...draft }))),
  });
  return readMassive({ motor: PORT, state });
};

describe('readMassive · the criteria (CA-10.1, CA-10.2)', () => {
  it('is on with 2,100 mL', () => {
    expect(massiveOf([{ bleedingMl: 2100 }]).marked).toBe(true);
  });

  it('is on with an IC of 1.80 and 900 mL', () => {
    expect(massiveOf([{ heartRate: 180, bleedingMl: 900 }]).marked).toBe(true);
  });

  it('is off with 700 mL and an IC of 1.10', () => {
    expect(massiveOf([{}])).toMatchObject({ marked: false, undetermined: false, notice: null });
  });
});

describe('readMassive · the limits (CA-10.3)', () => {
  it.each([
    [2000, 170, false],
    [2001, 170, true],
    [2000, 171, true],
    [1999, 170, false],
    [2000, 169, false],
  ] as const)('with %i mL and a heart rate of %i (IC /100) it is on: %s', (ml, rate, on) => {
    expect(massiveOf([{ bleedingMl: ml, heartRate: rate }]).marked).toBe(on);
  });
});

describe('readMassive · persistence (CA-10.4)', () => {
  it('stays on when a reevaluation brings smaller values', () => {
    expect(massiveOf([{ bleedingMl: 2100 }, { bleedingMl: 600 }]).marked).toBe(true);
  });

  it('turns on with a later measurement and stays on', () => {
    expect(massiveOf([{ bleedingMl: 700 }, { bleedingMl: 2100 }, { bleedingMl: 700 }]).marked).toBe(
      true,
    );
  });

  it('is off while no measurement reaches the criteria', () => {
    expect(massiveOf([{ bleedingMl: 700 }, { bleedingMl: 900 }]).marked).toBe(false);
  });

  it('is off before the HPP is confirmed even with an IC over 1.7 (R-MA-01 asks for the HPP)', () => {
    const early = massiveOf([{ bleedingMl: 100, heartRate: 180 }]);
    expect(early.marked).toBe(false);
  });
});

describe('readMassive · a missing datum (CA-10.5)', () => {
  const stateWith = (datos: Record<string, number>) => PORT.newSession({ pantalla: 'P-06', datos });

  it('is undetermined, not «No», with a volume that does not confirm and no IC', () => {
    expect(
      readMassive({ motor: PORT, state: stateWith({ volumen_sangrado: 1500 }) }),
    ).toMatchObject({
      marked: false,
      undetermined: true,
    });
  });

  it('is not undetermined when the volume alone already confirms it', () => {
    const massive = readMassive({ motor: PORT, state: stateWith({ volumen_sangrado: 2100 }) });
    expect(massive.undetermined).toBe(false);
  });

  it('is not undetermined with both data present and under the limits', () => {
    expect(massiveOf([{}])).toMatchObject({ marked: false, undetermined: false });
  });
});

describe('readMassive · the notice MSG-13 (CA-10.7, CA-10.8)', () => {
  it('says the protocol of massive transfusion of the institution in medium or high complexity', () => {
    expect(massiveOf([{ bleedingMl: 2100 }], 'MEDIUM_HIGH')).toEqual({
      marked: true,
      undetermined: false,
      notice: { text: MSG_13_MEDIUM_HIGH, variant: 'mediana_alta', critical: true },
      transfusionPackage: true,
    });
  });

  it('is the urgent referral, with no package of massive transfusion, in low complexity (V-13, HUHPP_006)', () => {
    expect(massiveOf([{ bleedingMl: 2100 }], 'LOW')).toEqual({
      marked: true,
      undetermined: false,
      notice: { text: MSG_13_LOW, variant: 'baja', critical: true },
      transfusionPackage: false,
    });
  });

  it('gives no notice while the mark is off', () => {
    expect(massiveOf([{}]).notice).toBeNull();
  });
});

describe('readMassive · property (CA-10.12)', () => {
  // Cada medición confirma la HPP por sí sola (500 mL o más) y la TAS es 100: el IC es FC / 100.
  const sequences = fc.array(
    fc.record({
      bleedingMl: fc.integer({ min: 500, max: 4000 }),
      heartRate: fc.integer({ min: 60, max: 200 }),
    }),
    { minLength: 1, maxLength: 5 },
  );

  it('is on if and only if some measurement is over 2,000 mL or over IC 1.7', () => {
    fc.assert(
      fc.property(sequences, (drafts) => {
        const expected = drafts.some((draft) => draft.bleedingMl > 2000 || draft.heartRate > 170);
        expect(massiveOf(drafts).marked).toBe(expected);
      }),
      { numRuns: 200 },
    );
  });
});
