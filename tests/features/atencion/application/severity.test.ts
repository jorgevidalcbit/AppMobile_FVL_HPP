/**
 * Tests for the reading of the stage of P-06 (HU-07, CA-07.1 to CA-07.13): the stage by IC and by
 * volume at both sides of each limit, the greater of the two, the volume that gives no stage under
 * the threshold, no stage while the hemorrhage is not confirmed, the stage that never goes down,
 * the measurement that assigned it, the notice of the engine and the rules version of that
 * measurement. The stage is calculated from the saved measurements, never stored.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { readSeverity } from '../../../../src/features/atencion/application/severity';
import { PORT } from '../../../core/motor/support';
import { measurementsOf, stateOf } from '../../../support/diagnosis-fixtures';
import { severityOf, withIc } from '../../../support/severity-fixtures';

describe('readSeverity · the greater of the stage by IC and by volume (CA-07.1 to CA-07.4)', () => {
  it('gives stage II with IC 0.80 and 1 200 mL: the volume wins (CA-07.1)', () => {
    expect(severityOf([{ bleedingMl: 1200, ...withIc(0.8) }])).toMatchObject({
      stage: 2,
      stageByIc: 1,
      stageByVolume: 2,
    });
  });

  it('gives stage III with IC 1.50 and 600 mL: the IC wins (CA-07.2)', () => {
    expect(severityOf([{ bleedingMl: 600, ...withIc(1.5) }])).toMatchObject({
      stage: 3,
      stageByIc: 3,
      stageByVolume: 1,
    });
  });

  it.each([
    [0.95, 1],
    [1.0, 2],
  ] as const)('gives with IC %f and 600 mL the stage %i (CA-07.3)', (ic, stage) => {
    expect(severityOf([{ bleedingMl: 600, ...withIc(ic) }])?.stage).toBe(stage);
  });

  it('gives stage I with criterion B, 400 mL and IC 0.85: under 500 mL the volume gives no stage (CA-07.4)', () => {
    // La TAD en 59 confirma por el criterio B; el IC de 0,85 decide.
    expect(
      severityOf([{ bleedingMl: 400, heartRate: 85, systolic: 100, diastolic: 59 }]),
    ).toMatchObject({ stage: 1, stageByIc: 1, stageByVolume: null });
  });
});

describe('readSeverity · limits of the stage by IC (CA-07.5)', () => {
  it.each([
    [0.99, 1],
    [1.0, 2],
    [1.4, 2],
    [1.41, 3],
  ] as const)('with IC %f the stage by IC is %i', (ic, stage) => {
    expect(severityOf([{ bleedingMl: 600, ...withIc(ic) }])).toMatchObject({
      stageByIc: stage,
      stage,
    });
  });

  it('compares the IC rounded to two decimals: 199 / 200 is 1.00 and gives stage II', () => {
    expect(
      severityOf([{ bleedingMl: 600, heartRate: 199, systolic: 200, diastolic: 80 }])?.stageByIc,
    ).toBe(2);
  });
});

describe('readSeverity · limits of the stage by volume (CA-07.6)', () => {
  it.each([
    [499, null],
    [500, 1],
    [999, 1],
    [1000, 2],
    [1499, 2],
    [1500, 3],
    [1501, 3],
  ] as const)('with %i mL (IC under 1) the stage by volume is %s', (bleedingMl, stage) => {
    // 500 mL o más confirman por el criterio A; con menos hace falta un signo: la TAS en 99.
    const sign = bleedingMl < 500 ? { systolic: 99, heartRate: 70 } : {};
    const severity = severityOf([{ bleedingMl, ...withIc(0.7), ...sign }]);
    expect(severity?.stageByVolume ?? null).toBe(stage);
    expect(severity?.stage).toBe(stage ?? 1);
  });
});

describe('readSeverity · no stage to show (CA-07.7)', () => {
  it('is undetermined with no measurements', () => {
    const state = stateOf([]);
    expect(readSeverity({ motor: PORT, state, measurements: [] })).toBeNull();
  });

  it('is undetermined while the hemorrhage is not confirmed, even with a high IC', () => {
    // 250 mL con FC 130 y TAS 100: no cumple los criterios; el estadio por IC no se asigna.
    expect(severityOf([{ bleedingMl: 250, ...withIc(1.3) }])).toBeNull();
  });

  it('is undetermined with 100 mL and nothing abnormal', () => {
    expect(severityOf([{ bleedingMl: 100 }])).toBeNull();
  });
});

describe('readSeverity · the stage never goes down and names its measurement (CA-07.8)', () => {
  it('lowers to stage I when a later measurement is milder, and names that one (V-52)', () => {
    const severity = severityOf([{ bleedingMl: 1200, ...withIc(0.8) }, { bleedingMl: 600 }]);
    expect(severity).toMatchObject({ stage: 1, assignedBy: { number: 2, bleedingMl: 600 } });
  });

  it('rises when a later measurement is worse and names that one', () => {
    const severity = severityOf([{ bleedingMl: 600 }, { bleedingMl: 1600, ...withIc(0.8) }]);
    expect(severity).toMatchObject({ stage: 3, assignedBy: { number: 2, bleedingMl: 1600 } });
  });

  it('takes the stage from the last measurement that calculated it', () => {
    const severity = severityOf([
      { bleedingMl: 600, ...withIc(0.8) },
      { bleedingMl: 1100, ...withIc(0.8) },
      { bleedingMl: 1200, ...withIc(0.8) },
    ]);
    expect(severity).toMatchObject({ stage: 2, assignedBy: { number: 3, bleedingMl: 1200 } });
  });

  it('does not take a stage from a measurement before the confirmation', () => {
    // La primera no cumple (250 mL con IC 1,30: estadio II por IC) y no asigna estadio.
    const severity = severityOf([{ bleedingMl: 250, ...withIc(1.3) }, { bleedingMl: 600 }]);
    expect(severity).toMatchObject({ stage: 1, assignedBy: { number: 2 } });
  });

  it('gives the stage of a measurement that does not meet the criteria once the HPP is confirmed', () => {
    const severity = severityOf([{ bleedingMl: 600 }, { bleedingMl: 100, ...withIc(1.5) }]);
    expect(severity).toMatchObject({ stage: 3, assignedBy: { number: 2 } });
  });
});

describe('readSeverity · what P-06 shows of the measurement (CA-07.9, CA-07.11)', () => {
  it('says the IC, the volume, the time and the rules version of the measurement that assigned it', () => {
    const measurements = measurementsOf([{ bleedingMl: 600, ...withIc(1.1) }]);
    const severity = readSeverity({ motor: PORT, state: stateOf(measurements), measurements });
    expect(severity?.assignedBy).toEqual({
      number: 1,
      at: measurements[0]!.occurredAt,
      offsetMin: measurements[0]!.offsetMin,
      shockIndex: 1.1,
      bleedingMl: 600,
      rulesVersion: measurements[0]!.rulesVersion,
    });
  });

  it('gives MSG-11 of the engine with the stage in Roman numerals', () => {
    expect(severityOf([{ bleedingMl: 1200, ...withIc(0.8) }])?.notices).toEqual([
      { id: 'MSG-11', text: 'Estadio II. Inicie manejo inmediato.', critical: true },
    ]);
    expect(severityOf([{ bleedingMl: 600, ...withIc(1.5) }])?.notices[0]?.text).toBe(
      'Estadio III. Inicie manejo inmediato.',
    );
  });

  it('gives only the notices of this story', () => {
    // Con más de 2.000 mL la hemorragia es masiva y el motor da otros avisos (MSG-13, de HU-10).
    const ids = severityOf([{ bleedingMl: 2500, ...withIc(0.8) }])?.notices.map((n) => n.id);
    expect(ids).toEqual(['MSG-11']);
  });

  it('reads the findings of the last measurement', () => {
    const severity = severityOf([
      { bleedingMl: 600, consciousness: 'NORMAL', temperatureTenthsC: 365 },
      {
        bleedingMl: 100,
        consciousness: 'AGITATED',
        skinColor: 'PALE_SWEATY',
        capillaryRefill: 'OVER_3S',
        temperatureTenthsC: 372,
      },
    ]);
    expect(severity?.findings).toEqual({
      consciousness: 'AGITATED',
      skinColor: 'PALE_SWEATY',
      capillaryRefill: 'OVER_3S',
      temperatureTenthsC: 372,
    });
  });

  it('has empty findings when the measurement left them without data', () => {
    const severity = severityOf([
      {
        bleedingMl: 600,
        consciousness: null,
        skinColor: null,
        capillaryRefill: null,
        temperatureTenthsC: null,
      },
    ]);
    expect(severity?.findings).toEqual({
      consciousness: null,
      skinColor: null,
      capillaryRefill: null,
      temperatureTenthsC: null,
    });
  });
});

describe('readSeverity · collapse or coagulopathy has no effect (CA-07.10, V-04)', () => {
  it.each([[true], [false], [null]] as const)(
    'gives the same stage with collapse or coagulopathy %s and never a stage IV',
    (collapseOrCoagulopathy) => {
      const severity = severityOf([{ bleedingMl: 600, ...withIc(1.1), collapseOrCoagulopathy }]);
      expect(severity?.stage).toBe(2);
    },
  );
});

describe('readSeverity · the mark of massive hemorrhage (HU-10, CA-10.6, CA-10.7)', () => {
  it('carries the mark and the notice MSG-13 of the engine with 2,100 mL (the fixtures are low complexity)', () => {
    expect(severityOf([{ bleedingMl: 2100 }])?.massive).toMatchObject({
      marked: true,
      notice: { variant: 'baja' },
    });
  });

  it('carries no mark with 700 mL', () => {
    expect(severityOf([{ bleedingMl: 700 }])?.massive).toMatchObject({
      marked: false,
      notice: null,
    });
  });

  it('keeps the mark with a later measurement that is milder (CA-10.4)', () => {
    expect(severityOf([{ bleedingMl: 2100 }, { bleedingMl: 600 }])?.massive.marked).toBe(true);
  });
});
