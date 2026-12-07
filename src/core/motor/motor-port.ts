/**
 * Port of the rules engine (APP-02, E-08). The rest of the app never imports the engine: it asks
 * this port, which hides the copy of `motor_reglas_hpp` under `engine/`. The engine is a pure
 * function of its input: the time arrives in `state.ahora` and there is no network, clock or
 * storage behind it (CA-E08.1, CA-E08.5).
 *
 * The engine keeps its own Spanish names (`Datos`, `EstadoSesion`, `ResultadoEvaluacion`…): they
 * are those of the rules JSON and of the analysis, so they are re-exported unchanged.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import type { ParcialSesion } from './engine/motor';
import type {
  Datos,
  EstadoSesion,
  ItemMensaje,
  Medicion,
  OpcionesEvaluar,
  ResultadoEvaluacion,
  Valor,
} from './engine/tipos';

export type {
  Datos,
  EstadoSesion,
  ItemMensaje,
  Medicion,
  OpcionesEvaluar,
  ParcialSesion,
  ResultadoEvaluacion,
  Valor,
};

// Campo de una pantalla: su clave (la de los datos) y su nombre (el que usan los mensajes del motor).
export type ScreenField = { readonly key: string; readonly name: string };

export type MotorPort = {
  // Versión del conjunto de reglas con el que se calcula (`parametros.version`): la lleva cada resultado guardado.
  readonly rulesVersion: string;
  // Versión del código del motor copiado.
  readonly motorVersion: string;
  // Sesión nueva (la hora de la sesión se fija en `ahora`).
  readonly newSession: (partial?: ParcialSesion) => EstadoSesion;
  // Evalúa una acción de una pantalla. Pura: no muta `state` y devuelve el estado nuevo en `estado`.
  readonly evaluate: (
    state: EstadoSesion,
    screen: string,
    action?: string,
    options?: OpcionesEvaluar,
  ) => ResultadoEvaluacion;
  // IC = FC ÷ TAS con dos decimales, el mismo que usan las reglas; null si falta un dato o la TAS no es positiva.
  readonly shockIndex: (heartRate: number, systolic: number) => number | null;
  // Campos de una pantalla en el orden de la pantalla; vacío si la pantalla no existe. Sirve para
  // ubicar en su campo un mensaje que el motor identifica por nombre (MSG-02, MSG-04, SYS-01).
  readonly screenFields: (screen: string) => readonly ScreenField[];
};
