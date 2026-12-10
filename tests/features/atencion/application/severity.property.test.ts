/**
 * Property tests of the stage of the hemorrhage (HU-07): P41 the stage of the engine is the one an
 * independent oracle gives from the thresholds of the stories, for any sequence of measurements
 * (values stuck to each threshold), and the measurement that assigned it is the first eligible one
 * that reached it; P42 the stage never goes down as measurements are added and never goes up
 * without a measurement that gives it; P43 the stage does not depend on the data of the patient,
 * nor on the order the measurements were saved in, and it is the stage the header shows.
 * 100 runs locally, 1 000 in CI (`FC_RUNS`).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import { stageOf } from '../../../../src/features/atencion/application/header-facts';
import { reconstructState } from '../../../../src/features/atencion/application/reconstruct-state';
import { readSeverity } from '../../../../src/features/atencion/application/severity';
import type { CompleteDraft } from '../../../../src/features/atencion/domain';
import { PORT } from '../../../core/motor/support';
import { recordsFor } from '../../../support/attention-fixtures';
import { measurementsOf, stateOf } from '../../../support/diagnosis-fixtures';
import {
  calmDraftArbitrary,
  thresholdDraftArbitrary,
} from '../../../support/measurement-arbitraries';
import { severityOf, severityOfMeasurements } from '../../../support/severity-fixtures';

const RUNS = Number(process.env.FC_RUNS ?? 100);

// El oráculo, con los umbrales de las historias y sin aritmética decimal. El IC se redondea a dos
// decimales (mitad hacia arriba): FC / TAS < 0,995 es estadio I; hasta 1,405 (sin llegar) es II.
const signCount = (draft: CompleteDraft): number =>
  [
    draft.systolic < 100,
    draft.diastolic < 60,
    draft.heartRate > 100,
    200 * draft.heartRate >= 199 * draft.systolic,
    draft.abnormalUterineTone === true,
  ].filter(Boolean).length;

// El criterio A exige 500 mL o más en menos de 2 horas (criterio_a_exige_menos_2h = true en las reglas).
const confirms = (draft: CompleteDraft): boolean =>
  (draft.bleedingMl >= 500 && draft.bleedingTime === 'LESS_THAN_2H') ||
  (draft.bleedingMl >= 300 && signCount(draft) > 0);

const stageByIc = (draft: CompleteDraft): 1 | 2 | 3 => {
  if (200 * draft.heartRate < 199 * draft.systolic) {
    return 1;
  }
  return 200 * draft.heartRate < 281 * draft.systolic ? 2 : 3;
};

// Volumen: menos de 500 mL no da estadio; 1 500 mL justos es 3 (V-42, provisional).
const stageByVolume = (draft: CompleteDraft): 1 | 2 | 3 | null => {
  if (draft.bleedingMl < 500) {
    return null;
  }
  if (draft.bleedingMl < 1000) {
    return 1;
  }
  return draft.bleedingMl < 1500 ? 2 : 3;
};

const stageOfDraft = (draft: CompleteDraft): 1 | 2 | 3 =>
  Math.max(stageByIc(draft), stageByVolume(draft) ?? 1) as 1 | 2 | 3;

// El estadio de una secuencia y el número de la medición que lo asignó (nulos si no hay).
const oracle = (drafts: readonly CompleteDraft[]) => {
  const firstConfirmed = drafts.findIndex(confirms);
  if (firstConfirmed === -1) {
    return { stage: null, number: null };
  }
  const eligible: readonly number[] = drafts.slice(firstConfirmed).map(stageOfDraft);
  const stage = Math.max(...eligible);
  return { stage, number: firstConfirmed + eligible.indexOf(stage) + 1 };
};

const anyDraft = fc.oneof(thresholdDraftArbitrary, thresholdDraftArbitrary, calmDraftArbitrary);

const sequences = fc.array(anyDraft, { minLength: 1, maxLength: 5 });

describe('P41 · the stage is the one the thresholds of the stories give', () => {
  it('is the greatest stage of the measurements from the first one that confirms', () => {
    fc.assert(
      fc.property(sequences, (drafts) => {
        const expected = oracle(drafts);
        const severity = severityOf(drafts);
        expect(severity?.stage ?? null).toBe(expected.stage);
        expect(severity?.assignedBy.number ?? null).toBe(expected.number);
      }),
      { numRuns: RUNS },
    );
  });

  it('gives the stage by IC and by volume of the measurement that assigned it', () => {
    fc.assert(
      fc.property(sequences, (drafts) => {
        const severity = severityOf(drafts);
        if (severity === null) {
          return;
        }
        const assigner = drafts[severity.assignedBy.number - 1]!;
        expect(severity.stageByIc).toBe(stageByIc(assigner));
        expect(severity.stageByVolume).toBe(stageByVolume(assigner));
        expect(severity.stage).toBe(Math.max(severity.stageByIc ?? 1, severity.stageByVolume ?? 1));
        expect(severity.assignedBy.bleedingMl).toBe(assigner.bleedingMl);
      }),
      { numRuns: RUNS },
    );
  });

  it('gives the same only notice, MSG-11, with the stage in Roman numerals', () => {
    fc.assert(
      fc.property(sequences, (drafts) => {
        const severity = severityOf(drafts);
        if (severity === null) {
          return;
        }
        const roman = ['I', 'II', 'III'][severity.stage - 1];
        expect(severity.notices).toEqual([
          { id: 'MSG-11', text: `Estadio ${roman}. Inicie manejo inmediato.`, critical: true },
        ]);
      }),
      { numRuns: RUNS },
    );
  });
});

describe('P42 · the stage never goes down', () => {
  it('does not go down when a measurement is added, whatever it says', () => {
    fc.assert(
      fc.property(sequences, anyDraft, (drafts, added) => {
        const before = severityOf(drafts)?.stage ?? 0;
        const after = severityOf([...drafts, added])?.stage ?? 0;
        expect(after).toBeGreaterThanOrEqual(before);
      }),
      { numRuns: RUNS },
    );
  });

  it('is monotone along the sequence: each prefix has a stage not above the next prefix', () => {
    fc.assert(
      fc.property(fc.array(anyDraft, { minLength: 2, maxLength: 5 }), (drafts) => {
        const stages = drafts.map((_, index) => severityOf(drafts.slice(0, index + 1))?.stage ?? 0);
        for (let index = 1; index < stages.length; index += 1) {
          expect(stages[index]).toBeGreaterThanOrEqual(stages[index - 1]!);
        }
      }),
      { numRuns: RUNS },
    );
  });

  it('keeps the stage and the measurement that gave it if what is added gives no more', () => {
    fc.assert(
      fc.property(
        sequences.filter((drafts) => oracle(drafts).stage !== null),
        anyDraft,
        (drafts, added) => {
          const before = severityOf(drafts)!;
          const after = severityOf([...drafts, added])!;
          if (after.stage === before.stage) {
            expect(after.assignedBy.number).toBe(before.assignedBy.number);
          }
        },
      ),
      { numRuns: RUNS },
    );
  });
});

describe('P43 · the stage does not depend on who is measured, nor on the order of saving', () => {
  it('does not depend on the data of the patient', () => {
    fc.assert(
      fc.property(
        sequences,
        fc.integer({ min: 400, max: 1_200 }),
        fc.integer({ min: 40, max: 160 }),
        (drafts, weightTenthsKg, years) => {
          const measurements = measurementsOf(drafts);
          const other = reconstructState({
            motor: PORT,
            level: 'LOW',
            patient: { birthDate: `${2026 - years}-06-15`, weightTenthsKg },
            measurements,
          });
          expect(readSeverity({ motor: PORT, state: other, measurements })).toEqual(
            readSeverity({ motor: PORT, state: stateOf(measurements), measurements }),
          );
        },
      ),
      { numRuns: RUNS },
    );
  });

  it('does not depend on the order in which the measurements are read', () => {
    fc.assert(
      fc.property(sequences, fc.integer({ min: 0, max: 1_000 }), (drafts, seed) => {
        const measurements = measurementsOf(drafts);
        const shuffled = [...measurements];
        let state = seed + 1;
        for (let index = shuffled.length - 1; index > 0; index -= 1) {
          state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
          const other = state % (index + 1);
          [shuffled[index], shuffled[other]] = [shuffled[other]!, shuffled[index]!];
        }
        expect(severityOfMeasurements(shuffled)).toEqual(severityOfMeasurements(measurements));
      }),
      { numRuns: RUNS },
    );
  });

  it('is the stage that the header shows for the same measurements', () => {
    const { startEvent } = recordsFor({ n: 1 });
    fc.assert(
      fc.property(sequences, (drafts) => {
        const measurements = measurementsOf(drafts);
        expect(stageOf(PORT, startEvent, measurements)).toBe(
          severityOfMeasurements(measurements)?.stage ?? null,
        );
      }),
      { numRuns: RUNS },
    );
  });
});
