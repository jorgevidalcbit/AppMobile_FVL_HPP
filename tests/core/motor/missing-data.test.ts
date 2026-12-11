/**
 * Missing data (E-08, CA-E08.3, N-19): with a mandatory datum missing the result is «indeterminate»
 * (three-valued logic, `null`) and the engine does not infer or decide.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { confirm, derived, evaluation, freshState, PORT } from './support';

describe('indeterminate results (CA-E08.3)', () => {
  it('with no volume the criteria are indeterminate', () => {
    const result = derived({ tas: 110, tad: 70, fc: 90, tiempo_sangrado: 'menos_2h' });
    expect(result.criterio_a).toBeNull();
    expect(result.criterio_b).toBeNull();
    expect(result.diagnostico_positivo).toBeNull();
  });

  it('with a volume below 500 and a missing vital sign, criterion B is indeterminate', () => {
    const result = derived({ volumen_sangrado: 400, tad: 70, fc: 90 });
    expect(result.criterio_a).toBe(false);
    expect(result.criterio_b).toBeNull();
    expect(result.diagnostico_positivo).toBeNull();
    expect(result.ic).toBeNull();
  });

  it('a criterion that is already true decides even if another datum is missing', () => {
    // 600 mL con menos de 2 horas cumple A sin necesitar la TAS (CA-04.13).
    const result = derived({
      volumen_sangrado: 600,
      tiempo_sangrado: 'menos_2h',
      tad: 70,
      fc: 90,
    });
    expect(result.criterio_a).toBe(true);
    expect(result.diagnostico_positivo).toBe(true);
  });

  it('does not confirm HPP and does not advance when the diagnosis is indeterminate', () => {
    const state = freshState({ volumen_sangrado: 400, tas: undefined });
    const result = PORT.evaluate(state, 'P-04', 'confirmar', { registrarHistorial: false });
    expect(result.estado.sesion.hpp_confirmada).toBe(false);
    expect(result.estado.sesion.resultado_diagnostico).toBeNull();
    expect(result.siguientePantalla).toBe('P-04');
    expect(result.alertas.map((alert) => alert.msg)).toContain('SYS-02');
  });

  it('a complete evaluation is never indeterminate', () => {
    const result = confirm(evaluation({ volumen_sangrado: 200 }));
    expect(result.derivadas.diagnostico_positivo).toBe(false);
    expect(result.estado.sesion.resultado_diagnostico).toBe('no_cumple');
  });

  it('the validation blocks the review while a mandatory datum is missing (VAL-06)', () => {
    const state = PORT.newSession({
      pantalla: 'P-03',
      ahora: 0,
      datos: { volumen_sangrado: 600, tiempo_sangrado: 'menos_2h', tas: 110, tad: 70 },
    });
    const result = PORT.evaluate(state, 'P-03', 'revisar_confirmar', { registrarHistorial: false });
    expect(result.bloqueado).toBe(true);
    expect(result.siguientePantalla).toBe('P-03');
    expect(result.alertas.map((alert) => alert.msg)).toContain('MSG-02');
  });
});
