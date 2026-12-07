/**
 * Helpers shared by the tests of the rules engine (E-08). They load the bundled rules and build the
 * engine directly (for parity with the source) and through the port (for what the app uses). All
 * the data are fictional.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { createMotorAdapter } from '../../../src/core/motor';
import type { ArchivoEscenarios } from '../../../src/core/motor/engine/escenarios';
import { crearMotor } from '../../../src/core/motor/engine/motor';
import type {
  Datos,
  EstadoSesion,
  ReglasHPP,
  ResultadoEvaluacion,
  Valor,
} from '../../../src/core/motor/engine/tipos';

export const loadRules = (): ReglasHPP =>
  JSON.parse(
    JSON.stringify(require('../../../src/core/motor/engine/reglas/reglas_hpp.json')),
  ) as ReglasHPP;

export const loadScenarios = (): ArchivoEscenarios =>
  require('../../../src/core/motor/engine/reglas/escenarios_hpp.json') as ArchivoEscenarios;

export const RULES = loadRules();
export const ENGINE = crearMotor(RULES);
export const PORT = createMotorAdapter(RULES, 'test');

export const NOW0 = Date.parse('2026-12-03T15:00:00-05:00');

// Una evaluación completa de P-03 (valores dentro de rango, ficticios).
export const evaluation = (overrides: Datos = {}): Datos => ({
  volumen_sangrado: 600,
  tiempo_sangrado: 'menos_2h',
  tas: 110,
  tad: 70,
  fc: 90,
  tono_uterino_anormal: false,
  ...overrides,
});

// Estado de partida en P-04 sin medición ni HPP confirmada.
export const freshState = (
  data: Datos = {},
  level: 'baja' | 'mediana_alta' = 'baja',
): EstadoSesion =>
  PORT.newSession({
    pantalla: 'P-04',
    ahora: NOW0,
    datos: { ...evaluation(), peso: 70, ...data },
    sesion: { nivel: level },
  });

export const confirm = (
  data: Datos = {},
  parameters?: Record<string, Valor>,
): ResultadoEvaluacion =>
  PORT.evaluate(freshState(data), 'P-04', 'confirmar', {
    parametros: parameters,
    registrarHistorial: false,
  });

// Variables derivadas de una evaluación (sin acciones: pantalla P-03 en `mostrar`).
export const derived = (data: Datos): Record<string, Valor> =>
  PORT.evaluate(
    PORT.newSession({ pantalla: 'P-03', ahora: NOW0, datos: data }),
    'P-03',
    'mostrar',
    { registrarHistorial: false },
  ).derivadas;
