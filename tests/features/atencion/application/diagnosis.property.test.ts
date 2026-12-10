/**
 * Property tests of the diagnosis result (HU-04): P38 the result of the engine is the one an
 * independent oracle gives from the thresholds of the stories, for any sequence of measurements
 * (values stuck to each threshold); P39 once confirmed the result, its criterion and the time of the
 * first confirmation never change whatever is measured afterwards, nor the order they are read in.
 * 100 runs locally, 1 000 in CI (`FC_RUNS`).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import {
  readDiagnosis,
  type Diagnosis,
} from '../../../../src/features/atencion/application/diagnosis';
import type { CompleteDraft } from '../../../../src/features/atencion/domain';
import { PORT } from '../../../core/motor/support';
import {
  diagnosisOf,
  FIRST_AT,
  measurementsOf,
  stateOf,
} from '../../../support/diagnosis-fixtures';
import {
  calmDraftArbitrary,
  thresholdDraftArbitrary,
} from '../../../support/measurement-arbitraries';

const RUNS = Number(process.env.FC_RUNS ?? 100);

// El oráculo: los umbrales de las historias (A: 500 mL o más; B: 300 mL o más con un signo anormal:
// TAS <100, TAD <60, FC >100, IC ≥1 con dos decimales o tono uterino anormal). El IC redondeado a
// dos decimales llega a 1 desde 0,995: FC / TAS ≥ 199 / 200, sin aritmética decimal.
const signCount = (draft: CompleteDraft): number =>
  [
    draft.systolic < 100,
    draft.diastolic < 60,
    draft.heartRate > 100,
    200 * draft.heartRate >= 199 * draft.systolic,
    draft.abnormalUterineTone === true,
  ].filter(Boolean).length;

const meetsB = (draft: CompleteDraft): boolean => draft.bleedingMl >= 300 && signCount(draft) > 0;

const meetsA = (draft: CompleteDraft): boolean =>
  draft.bleedingMl >= 500 && draft.bleedingTime === 'LESS_THAN_2H';

const confirms = (draft: CompleteDraft): boolean => meetsA(draft) || meetsB(draft);

const anyDraft = fc.oneof(thresholdDraftArbitrary, calmDraftArbitrary, calmDraftArbitrary);

const sequences = fc.array(anyDraft, { minLength: 1, maxLength: 5 });

describe('P38 · the result is the one the thresholds of the stories give', () => {
  it('confirms exactly when some measurement meets A or B, with the criterion of the first', () => {
    fc.assert(
      fc.property(sequences, (drafts) => {
        const diagnosis = diagnosisOf(drafts);
        const firstIndex = drafts.findIndex(confirms);
        if (firstIndex === -1) {
          expect(diagnosis).toMatchObject({ result: 'NOT_MET', criterion: null, signs: [] });
          expect(diagnosis?.confirmedAt).toBeNull();
          return;
        }
        const first = drafts[firstIndex]!;
        expect(diagnosis).toMatchObject({
          result: 'CONFIRMED',
          criterion: meetsB(first) ? 'B' : 'A',
          confirmedAt: FIRST_AT + firstIndex * 60_000,
          confirmedOffsetMin: -300,
        });
        expect(diagnosis?.signs).toHaveLength(meetsB(first) ? signCount(first) : 0);
      }),
      { numRuns: RUNS },
    );
  });

  it('gives MSG-08 with the letter of the criterion or MSG-09, and MSG-34 only when confirmed', () => {
    fc.assert(
      fc.property(sequences, (drafts) => {
        const diagnosis = diagnosisOf(drafts)!;
        const ids = diagnosis.notices.map((notice) => notice.id);
        if (diagnosis.result === 'NOT_MET') {
          expect(ids).toEqual(['MSG-09']);
          return;
        }
        expect(ids).toEqual(['MSG-08', 'MSG-34']);
        expect(diagnosis.notices[0]?.text).toBe(
          'Se ha confirmado el diagnóstico de hemorragia posparto. Por favor, comuníquese con su Hospital Padrino Urgente',
        );
      }),
      { numRuns: RUNS },
    );
  });
});

// Todo el diagnóstico menos los factores de la caja de HU-09.
const withoutFactors = (diagnosis: Diagnosis | null) =>
  diagnosis === null
    ? null
    : {
        result: diagnosis.result,
        criterion: diagnosis.criterion,
        signs: diagnosis.signs,
        confirmedAt: diagnosis.confirmedAt,
        confirmedOffsetMin: diagnosis.confirmedOffsetMin,
        notices: diagnosis.notices,
      };

describe('HU-09 · the factors of «Probabilidad de muerte»', () => {
  it('are seven once confirmed and none otherwise, and the five without field are never highlighted', () => {
    fc.assert(
      fc.property(sequences, (drafts) => {
        const diagnosis = diagnosisOf(drafts)!;
        if (diagnosis.result === 'NOT_MET') {
          expect(diagnosis.deathFactors).toEqual([]);
          return;
        }
        expect(diagnosis.deathFactors).toHaveLength(7);
        expect(
          diagnosis.deathFactors.filter((factor) => !factor.hasField && factor.highlighted),
        ).toEqual([]);
      }),
      { numRuns: RUNS },
    );
  });
});

describe('P39 · once confirmed it stays confirmed', () => {
  it('keeps the result, the criterion, the signs and the time whatever is measured afterwards', () => {
    fc.assert(
      fc.property(
        thresholdDraftArbitrary.filter(confirms),
        fc.array(anyDraft, { minLength: 1, maxLength: 4 }),
        (confirming, later) => {
          const alone = diagnosisOf([confirming]);
          const after = diagnosisOf([confirming, ...later]);
          // Los factores de «Probabilidad de muerte» siguen la última medición (CA-09.6): son lo único
          // que cambia; el resultado, el criterio, los signos y la hora se quedan.
          expect(withoutFactors(after)).toEqual(withoutFactors(alone));
          expect(after?.result).toBe('CONFIRMED');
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
        expect(
          readDiagnosis({ motor: PORT, state: stateOf(shuffled), measurements: shuffled }),
        ).toEqual(readDiagnosis({ motor: PORT, state: stateOf(measurements), measurements }));
      }),
      { numRuns: RUNS },
    );
  });
});
