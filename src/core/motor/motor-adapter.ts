/**
 * Implements `MotorPort` over the copy of the engine. `shockIndex` uses the same derivation as the
 * rules (`calcularDerivadas`), not a second formula, so the IC shown while typing is the one the
 * diagnosis will use (N-03: it is compared rounded to two decimals).
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import { calcularDerivadas } from './engine/derivadas';
import { crearMotor, sesionInicial } from './engine/motor';
import type { ReglasHPP } from './engine/tipos';
import type { MotorPort } from './motor-port';

export const createMotorAdapter = (rules: ReglasHPP, motorVersion: string): MotorPort => {
  const engine = crearMotor(rules);
  const params = engine.parametros();
  return {
    rulesVersion: rules.parametros.version,
    motorVersion,
    newSession: (partial) => engine.nuevaSesion(partial),
    evaluate: (state, screen, action, options) => engine.evaluar(state, screen, action, options),
    shockIndex: (heartRate, systolic) => {
      const derived = calcularDerivadas({
        datos: { fc: heartRate, tas: systolic },
        sesion: sesionInicial(),
        mediciones: [],
        marcas: {},
        params,
        ahora: null,
      });
      return typeof derived.ic === 'number' ? derived.ic : null;
    },
    screenFields: (screen) =>
      (rules.pantallas.find((item) => item.id === screen)?.campos ?? []).map((field) => ({
        key: field.clave,
        name: field.nombre,
      })),
  };
};
