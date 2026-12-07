/**
 * Exact thresholds of the rules (E-08, CA-E08.2, RNF-29): 299/300, 499/500, 999/1000,
 * 1.499/1.500/1.501, 2.000/2.001 mL, IC 1 / 1,4 / 1,7 and 250/251 mL of the tamponade test. Each
 * pair gives the result on each side of the cut; a change in the engine copy that moves a cut fails here.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { createMotorAdapter } from '../../../src/core/motor';
import { derived, evaluation, freshState, loadRules, PORT } from './support';

// Sin signos del criterio B: TAS 110, TAD 70, FC 90 (IC 0,82) y tono normal.
const calm = (volume: number) => derived(evaluation({ volumen_sangrado: volume }));

describe('volume thresholds (CA-E08.2)', () => {
  it.each([
    [299, false],
    [300, true],
  ])('criterion B with a sign: %i mL -> %s', (volume, expected) => {
    // TAS 95 es un signo del criterio B (TAS < 100).
    const result = derived(evaluation({ volumen_sangrado: volume, tas: 95 }));
    expect(result.criterio_b).toBe(expected);
    expect(result.diagnostico_positivo).toBe(expected);
  });

  it('criterion B without signs does not confirm at 300 mL', () => {
    expect(calm(300).criterio_b).toBe(false);
    expect(calm(300).diagnostico_positivo).toBe(false);
  });

  it.each([
    [499, false],
    [500, true],
  ])('criterion A: %i mL -> %s', (volume, expected) => {
    const result = calm(volume);
    expect(result.criterio_a).toBe(expected);
    expect(result.diagnostico_positivo).toBe(expected);
    expect(result.criterio_confirmador).toBe(expected ? 'A' : null);
  });

  it.each([
    [499, null],
    [500, 1],
    [999, 1],
    [1000, 2],
    [1499, 2],
    [1500, 3],
    [1501, 3],
  ])('stage by volume: %i mL -> %s', (volume, stage) => {
    expect(calm(volume).estadio_volumen).toBe(stage);
  });

  it.each([
    [2000, false],
    [2001, true],
  ])('massive hemorrhage by volume: %i mL -> %s', (volume, expected) => {
    expect(calm(volume).hemorragia_masiva_calc).toBe(expected);
  });

  it.each([
    [250, false],
    [251, true],
  ])('tamponade test of 10 minutes: %i mL -> negative = %s', (volume, negative) => {
    const result = derived({ volumen_prueba_taponamiento: volume });
    expect(result.prueba_taponamiento_negativa).toBe(negative);
  });
});

describe('shock index thresholds (CA-E08.2)', () => {
  // IC = FC ÷ TAS con TAS 100: el IC es FC / 100.
  const withIc = (heartRate: number, volume = 300) =>
    derived(evaluation({ volumen_sangrado: volume, tas: 100, tad: 70, fc: heartRate }));

  it.each([
    [99, 0.99, false],
    [100, 1, true],
  ])('criterion B by IC: FC %i / TAS 100 = %s -> sign present = %s', (heartRate, ic, expected) => {
    const result = withIc(heartRate);
    expect(result.ic).toBe(ic);
    expect(result.criterio_b).toBe(expected);
  });

  it.each([
    [99, 1],
    [100, 2],
    [140, 2],
    [141, 3],
  ])('stage by IC: FC %i / TAS 100 -> stage %s', (heartRate, stage) => {
    expect(withIc(heartRate, 600).estadio_ic).toBe(stage);
  });

  it.each([
    [170, false],
    [171, true],
  ])('massive hemorrhage by IC: FC %i / TAS 100 -> %s', (heartRate, expected) => {
    expect(withIc(heartRate, 600).hemorragia_masiva_calc).toBe(expected);
  });

  it('compares the IC rounded to two decimals (N-03)', () => {
    // 100 / 101 = 0,990099…: se muestra 0,99 y no llega a 1.
    expect(derived(evaluation({ fc: 100, tas: 101 })).ic).toBe(0.99);
    // 100 / 99,5 no es entero; 200 / 199 = 1,005025…: se redondea a 1,01.
    expect(derived(evaluation({ fc: 200, tas: 199 })).ic).toBe(1.01);
  });
});

describe('a threshold in the rules JSON changes the result without touching the interface (CA-E08.6)', () => {
  it('moves the cut of criterion A', () => {
    const rules = loadRules();
    rules.parametros.valores.vol_criterio_a.valor = 700;
    const changed = createMotorAdapter(rules, 'test');
    const state = freshState({ volumen_sangrado: 600 });
    const options = { registrarHistorial: false };
    const before = PORT.evaluate(state, 'P-04', 'confirmar', options);
    const after = changed.evaluate(state, 'P-04', 'confirmar', options);
    expect(before.estado.sesion.resultado_diagnostico).toBe('hpp');
    expect(after.estado.sesion.resultado_diagnostico).toBe('no_cumple');
  });
});
