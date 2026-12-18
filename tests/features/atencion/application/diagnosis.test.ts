/**
 * Tests for the reading of the diagnosis result of P-05 (HU-04, CA-04.1 to CA-04.12): criterion A or
 * B with the thresholds of the engine at both sides of each limit, the result that stays once it is
 * confirmed, «No cumple» while no measurement confirms, the texts of the engine and the time of the
 * first confirmation. The result is calculated from the saved measurements, never stored.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import { readDiagnosis } from '../../../../src/features/atencion/application/diagnosis';
import { PORT } from '../../../core/motor/support';
import {
  CALM,
  diagnosisOf,
  FIRST_AT,
  measurementsOf,
  stateOf,
} from '../../../support/diagnosis-fixtures';

const MSG_09 =
  'No cumple con la definición de hemorragia posparto en este momento. Continúe la vigilancia clínica.';

describe('readDiagnosis · criterion A (CA-04.1, CA-04.2)', () => {
  it('confirms with 550 mL and nothing abnormal, by criterion A', () => {
    expect(diagnosisOf([{ bleedingMl: 550 }])).toMatchObject({
      result: 'CONFIRMED',
      criterion: 'A',
      signs: [],
    });
  });

  it.each([
    [499, 'NOT_MET'],
    [500, 'CONFIRMED'],
    [501, 'CONFIRMED'],
  ] as const)('with %i mL and no sign the result is %s', (bleedingMl, result) => {
    expect(diagnosisOf([{ bleedingMl }])?.result).toBe(result);
  });

  it('requires bleeding time under two hours for criterion A (HUHPP_004)', () => {
    expect(diagnosisOf([{ bleedingMl: 550, bleedingTime: 'TWO_HOURS_OR_MORE' }])).toMatchObject({
      result: 'NOT_MET',
      criterion: null,
    });
  });
});

describe('readDiagnosis · criterion B (CA-04.3 to CA-04.8)', () => {
  it('confirms with 350 mL and a systolic of 95, by criterion B with that sign', () => {
    expect(diagnosisOf([{ bleedingMl: 350, systolic: 95 }])).toMatchObject({
      result: 'CONFIRMED',
      criterion: 'B',
      signs: ['TAS <100'],
    });
  });

  it('confirms with 300 mL and an abnormal uterine tone', () => {
    expect(diagnosisOf([{ bleedingMl: 300, abnormalUterineTone: true }])).toMatchObject({
      result: 'CONFIRMED',
      criterion: 'B',
      signs: ['Tono uterino anormal'],
    });
  });

  it.each([
    ['volume 299 mL with an abnormal tone', { bleedingMl: 299, abnormalUterineTone: true }],
    ['volume 350 mL with systolic 100', { bleedingMl: 350, systolic: 100 }],
    ['volume 350 mL with diastolic 60', { bleedingMl: 350, diastolic: 60 }],
    ['volume 350 mL with heart rate 100', { bleedingMl: 350, heartRate: 100 }],
    ['volume 350 mL with IC 0.99 (99 / 100)', { bleedingMl: 350, heartRate: 99, systolic: 100 }],
    ['volume 350 mL with IC 0.80 and normal signs', { bleedingMl: 350 }],
    ['volume 250 mL with heart rate 130', { bleedingMl: 250, heartRate: 130 }],
  ] as const)('does not confirm: %s', (_title, draft) => {
    expect(diagnosisOf([draft])).toMatchObject({ result: 'NOT_MET', criterion: null, signs: [] });
  });

  it.each([
    ['systolic 99', { systolic: 99 }, 'TAS <100'],
    ['diastolic 59', { diastolic: 59 }, 'TAD <60'],
    ['heart rate 101', { heartRate: 101 }, 'FC >100'],
    ['IC 1.00 (100 / 100)', { heartRate: 100, systolic: 100 }, 'IC ≥1'],
  ] as const)('confirms by the sign of %s', (_title, sign, label) => {
    expect(diagnosisOf([{ bleedingMl: 350, ...sign }])).toMatchObject({
      result: 'CONFIRMED',
      criterion: 'B',
      signs: [label],
    });
  });

  it('names every abnormal sign of the measurement that confirmed, in the order of the engine', () => {
    const diagnosis = diagnosisOf([
      { bleedingMl: 350, systolic: 95, heartRate: 120, abnormalUterineTone: true },
    ]);
    expect(diagnosis?.signs).toEqual(['TAS <100', 'FC >100', 'IC ≥1', 'Tono uterino anormal']);
  });

  it('takes criterion B when both are met, as the engine does (B is evaluated first)', () => {
    expect(diagnosisOf([{ bleedingMl: 600, systolic: 95 }])).toMatchObject({
      criterion: 'B',
      signs: ['TAS <100'],
    });
  });
});

describe('readDiagnosis · the result stays (CA-04.9, CA-04.10)', () => {
  it('stays confirmed, with its criterion and signs, after a measurement that is normal', () => {
    const diagnosis = diagnosisOf([{ bleedingMl: 350, systolic: 95 }, { bleedingMl: 100 }]);
    expect(diagnosis).toMatchObject({ result: 'CONFIRMED', criterion: 'B', signs: ['TAS <100'] });
  });

  it('keeps the criterion of the first confirmation when a later measurement meets the other', () => {
    const diagnosis = diagnosisOf([{ bleedingMl: 350, systolic: 95 }, { bleedingMl: 600 }]);
    expect(diagnosis).toMatchObject({ criterion: 'B', signs: ['TAS <100'] });
    expect(diagnosis?.notices.find((notice) => notice.id === 'MSG-08')?.text).toBe(
      'Se ha confirmado el diagnóstico de hemorragia posparto. Por favor, comuníquese con su Hospital Padrino Urgente',
    );
  });

  it('turns to confirmed with the time of the measurement that confirmed it', () => {
    const diagnosis = diagnosisOf([{ bleedingMl: 100 }, { bleedingMl: 100 }, { bleedingMl: 600 }]);
    expect(diagnosis).toMatchObject({
      result: 'CONFIRMED',
      criterion: 'A',
      confirmedAt: FIRST_AT + 2 * 60_000,
    });
  });

  it('keeps the time of the first confirmation when a later measurement confirms again', () => {
    const diagnosis = diagnosisOf([{ bleedingMl: 600 }, { bleedingMl: 700 }]);
    expect(diagnosis?.confirmedAt).toBe(FIRST_AT);
  });

  it('gives the time offset in which the confirming measurement was saved', () => {
    const measurements = [
      ...measurementsOf([{ bleedingMl: 100 }], -300),
      ...measurementsOf([{ bleedingMl: 100 }, { bleedingMl: 600 }], -240).slice(1),
    ];
    const diagnosis = readDiagnosis({ motor: PORT, state: stateOf(measurements), measurements });
    expect(diagnosis?.confirmedOffsetMin).toBe(-240);
  });

  it('gives the same diagnosis whatever the order the measurements are read in', () => {
    const measurements = measurementsOf([{ bleedingMl: 100 }, { bleedingMl: 350, heartRate: 120 }]);
    const reversed = [...measurements].reverse();
    const read = (items: typeof measurements) =>
      readDiagnosis({ motor: PORT, state: stateOf(items), measurements: items });
    expect(read(reversed)).toEqual(read(measurements));
  });
});

describe('readDiagnosis · each evaluation is judged with its own data (HUHPP_006)', () => {
  const resultsOf = (drafts: Parameters<typeof measurementsOf>[0]): readonly string[] =>
    stateOf(measurementsOf(drafts)).mediciones.map((measurement) => measurement.resultado);

  it('does not carry the abnormal tone of an earlier evaluation into the next one', () => {
    // La primera confirma por el tono (300 mL); la segunda no lo registra y no tiene ningún signo.
    expect(
      resultsOf([
        { bleedingMl: 300, abnormalUterineTone: true },
        { bleedingMl: 300, abnormalUterineTone: null },
      ]),
    ).toEqual(['hpp', 'no_cumple']);
  });

  it('does not carry the abnormal signs of an earlier evaluation into the next one', () => {
    expect(
      resultsOf([
        { bleedingMl: 350, systolic: 95 },
        { bleedingMl: 350, systolic: 120 },
      ]),
    ).toEqual(['hpp', 'no_cumple']);
  });

  it('judges again a negative evaluation and confirms with the new data only', () => {
    expect(resultsOf([{ bleedingMl: 100 }, { bleedingMl: 550 }])).toEqual(['no_cumple', 'hpp']);
  });
});

describe('readDiagnosis · factors of «Probabilidad de muerte» (HUHPP_007)', () => {
  const idsOf = (drafts: Parameters<typeof diagnosisOf>[0]): readonly string[] | undefined =>
    diagnosisOf(drafts)?.deathFactors.map((factor) => factor.id);

  it('gives the seven factors once the HPP is confirmed, by criterion A or B', () => {
    expect(idsOf([{ bleedingMl: 550 }])).toHaveLength(7);
    expect(idsOf([{ bleedingMl: 350, systolic: 95 }])).toHaveLength(7);
  });

  it('gives no factor while the result is «No cumple»', () => {
    expect(idsOf([{ bleedingMl: 499 }])).toEqual([]);
  });

  it('gives the same seven factors when a later evaluation confirms (escenario 3)', () => {
    expect(idsOf([{ bleedingMl: 100 }, { bleedingMl: 550 }])).toEqual(idsOf([{ bleedingMl: 550 }]));
  });

  it('does not change the result or the criterion of the diagnosis', () => {
    expect(diagnosisOf([{ bleedingMl: 550 }])).toMatchObject({
      result: 'CONFIRMED',
      criterion: 'A',
    });
  });
});

describe('readDiagnosis · «No cumple» (CA-04.8, CA-04.11)', () => {
  it('gives the notice MSG-09 of the engine and no time', () => {
    expect(diagnosisOf([{ bleedingMl: 499 }])).toEqual({
      result: 'NOT_MET',
      criterion: null,
      signs: [],
      confirmedAt: null,
      confirmedOffsetMin: null,
      notices: [{ id: 'MSG-09', text: MSG_09, critical: false }],
      deathFactors: [],
    });
  });

  it('stays «No cumple» after more measurements that do not confirm', () => {
    expect(diagnosisOf([{ bleedingMl: 100 }, { bleedingMl: 299 }, { bleedingMl: 0 }])?.result).toBe(
      'NOT_MET',
    );
  });

  it('is undetermined (null) when nothing was measured', () => {
    expect(diagnosisOf([])).toBeNull();
  });
});

describe('readDiagnosis · the texts are the engine’s (CA-04.1, CA-04.12)', () => {
  it('gives MSG-08 and MSG-34, both critical', () => {
    expect(diagnosisOf([{ bleedingMl: 550 }])?.notices).toEqual([
      {
        id: 'MSG-08',
        text: 'Se ha confirmado el diagnóstico de hemorragia posparto. Por favor, comuníquese con su Hospital Padrino Urgente',
        critical: true,
      },
      { id: 'MSG-34', text: 'Comuníquese con el Hospital Padrino.', critical: true },
    ]);
  });

  it('gives the exact confirmation message in MSG-08 for both criterion A and criterion B', () => {
    const text = (draft: object) =>
      diagnosisOf([draft])?.notices.find((notice) => notice.id === 'MSG-08')?.text;
    const expected =
      'Se ha confirmado el diagnóstico de hemorragia posparto. Por favor, comuníquese con su Hospital Padrino Urgente';
    expect(text({ bleedingMl: 350, systolic: 95 })).toBe(expected);
    expect(text({ bleedingMl: 550 })).toBe(expected);
  });

  it('never gives MSG-08 or MSG-34 together with MSG-09', () => {
    const confirmed = diagnosisOf([{ bleedingMl: 550 }])!;
    const notMet = diagnosisOf([{ bleedingMl: 100 }])!;
    expect(confirmed.notices.map((notice) => notice.id)).not.toContain('MSG-09');
    expect(notMet.notices.map((notice) => notice.id)).toEqual(['MSG-09']);
  });
});

describe('readDiagnosis · it does not write nor change what it reads', () => {
  it('does not change the state or the measurements it receives', () => {
    const measurements = measurementsOf([CALM, { bleedingMl: 550 }]);
    const state = stateOf(measurements);
    const before = JSON.stringify({ state, measurements });
    readDiagnosis({ motor: PORT, state, measurements });
    expect(JSON.stringify({ state, measurements })).toBe(before);
  });

  it('does not add rows to the history of the engine', () => {
    const measurements = measurementsOf([{ bleedingMl: 550 }]);
    const state = stateOf(measurements);
    const length = state.historial.length;
    readDiagnosis({ motor: PORT, state, measurements });
    expect(state.historial).toHaveLength(length);
  });
});
