/**
 * Tests for the reading of the history of measurements of P-13 (E-09, CA-E09.1 to CA-E09.6): every
 * saved measurement as a row, from the most recent to the oldest; what was typed, the IC and the
 * result that the engine gives each measurement; the stage each one calculates (none before the
 * first that meets the definition); no matter the order the events were saved in; and no steps
 * until the stories that mark them exist. The history is calculated from the saved measurements,
 * never stored.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { readHistory } from '../../../../src/features/atencion/application/history';
import type { MeasurementEvent } from '../../../../src/features/atencion/domain';
import { CALM, FIRST_AT, measurementsOf, stateOf } from '../../../support/diagnosis-fixtures';
import { withIc } from '../../../support/severity-fixtures';

const historyOf = (
  measurements: readonly MeasurementEvent[],
  // Orden en el que llegan los eventos a la lectura (puede no ser el del tiempo).
  arrival: readonly MeasurementEvent[] = measurements,
) => readHistory({ state: stateOf(measurements), measurements: arrival });

const HPP = { bleedingMl: 1200, ...withIc(1.1) };
// Con 600 mL y el tono anormal el volumen da estadio II y el IC decide hacia abajo o hacia arriba.
const WITH_TONE = { bleedingMl: 600, abnormalUterineTone: true };

describe('readHistory · rows (CA-E09.1)', () => {
  it('has no rows without measurements', () => {
    expect(historyOf([])).toEqual({ rows: [], steps: [] });
  });

  it('lists the most recent measurement first and numbers them by order of time', () => {
    const { rows } = historyOf(measurementsOf([CALM, HPP, { ...HPP, bleedingMl: 1500 }]));
    expect(rows.map((row) => row.number)).toEqual([3, 2, 1]);
    expect(rows.map((row) => row.bleedingMl)).toEqual([1500, 1200, 100]);
    expect(rows[0]!.at).toBeGreaterThan(rows[1]!.at);
    expect(rows[1]!.at).toBeGreaterThan(rows[2]!.at);
  });

  it('does not depend on the order the events arrive in', () => {
    const measurements = measurementsOf([CALM, HPP, { ...HPP, bleedingMl: 1500 }]);
    const shuffled = [measurements[2]!, measurements[0]!, measurements[1]!];
    expect(historyOf(measurements, shuffled)).toEqual(historyOf(measurements));
  });

  it('carries what was typed and the time with its offset from UTC', () => {
    const [row] = historyOf(
      measurementsOf([{ ...HPP, systolic: 100, diastolic: 60, heartRate: 110 }], -300),
    ).rows;
    expect(row).toMatchObject({
      eventId: expect.any(String),
      number: 1,
      at: FIRST_AT,
      offsetMin: -300,
      bleedingMl: 1200,
      systolic: 100,
      diastolic: 60,
      heartRate: 110,
    });
  });

  it('gives each row the IC of that measurement, as the engine calculates it', () => {
    const { rows } = historyOf(measurementsOf([CALM, { ...HPP, ...withIc(1.1) }]));
    expect(rows.map((row) => row.shockIndex)).toEqual([1.1, 0.73]);
  });

  it('throws when the rebuilt state does not match the saved measurements', () => {
    const measurements = measurementsOf([CALM, HPP]);
    expect(() => readHistory({ state: stateOf(measurements.slice(0, 1)), measurements })).toThrow(
      'does not match',
    );
  });
});

describe('readHistory · result of each measurement (CA-E09.3)', () => {
  it('says «met» for a measurement that meets the definition and «not met» for one that does not', () => {
    const { rows } = historyOf(measurementsOf([CALM, HPP]));
    expect(rows.map((row) => row.result)).toEqual(['MET', 'NOT_MET']);
  });

  it('does not revert the earlier ones when a later measurement does not meet it (N-12)', () => {
    const { rows } = historyOf(measurementsOf([HPP, CALM]));
    expect(rows.map((row) => row.result)).toEqual(['NOT_MET', 'MET']);
  });

  it.each([
    [299, 'NOT_MET'],
    [300, 'NOT_MET'],
    [499, 'NOT_MET'],
    [500, 'MET'],
  ] as const)('with %i mL and no abnormal sign the result is %s', (bleedingMl, result) => {
    const [row] = historyOf(measurementsOf([{ ...CALM, bleedingMl }])).rows;
    expect(row!.result).toBe(result);
  });

  it('meets the definition with 300 mL and one abnormal sign (criterion B)', () => {
    const [row] = historyOf(measurementsOf([{ ...CALM, bleedingMl: 300, diastolic: 59 }])).rows;
    expect(row!.result).toBe('MET');
  });
});

describe('readHistory · stage of each measurement (CA-E09.4)', () => {
  it('has no stage before the first measurement that meets the definition', () => {
    const { rows } = historyOf(measurementsOf([CALM, CALM, HPP]));
    expect(rows.map((row) => row.stage)).toEqual([2, null, null]);
  });

  it('shows the stage that each measurement calculates, also when it goes down', () => {
    const { rows } = historyOf(
      measurementsOf([
        { ...WITH_TONE, ...withIc(1.1) },
        { ...WITH_TONE, ...withIc(0.8) },
      ]),
    );
    // El estadio de la fila es el de esa medición; el de la atención no baja y lo dice P-05/P-06.
    expect(rows.map((row) => row.stage)).toEqual([1, 2]);
  });

  it('shows stage III for IC 1.50 and stage I for IC 0.99 with 600 mL', () => {
    const { rows } = historyOf(
      measurementsOf([
        { ...WITH_TONE, ...withIc(1.5) },
        { ...WITH_TONE, ...withIc(0.99) },
      ]),
    );
    expect(rows.map((row) => row.stage)).toEqual([1, 3]);
  });

  it('keeps the stage of a later measurement that does not meet the definition', () => {
    const { rows } = historyOf(measurementsOf([HPP, CALM]));
    expect(rows[0]).toMatchObject({ result: 'NOT_MET', stage: 1 });
  });
});

describe('readHistory · steps and interventions (CA-E09.2)', () => {
  it('has no steps until the stories that mark them exist', () => {
    expect(historyOf(measurementsOf([HPP])).steps).toEqual([]);
  });
});
