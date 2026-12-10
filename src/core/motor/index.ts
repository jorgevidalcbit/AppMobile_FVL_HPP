/**
 * Public surface of the rules engine module (APP-02). Only `features/atencion` (the clinical flow
 * service) calls the engine; every other module goes through that service.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

export type {
  Datos,
  EstadoSesion,
  ItemMensaje,
  Medicion,
  MotorPort,
  OpcionesEvaluar,
  ParcialSesion,
  ResultadoEvaluacion,
  ScreenField,
  Valor,
} from './motor-port';
export { createMotorAdapter } from './motor-adapter';
export {
  BUNDLED_RULES_SOURCE,
  bundledMotorVersion,
  bundledRulesVersion,
  createMotorProvider,
  getMotorProvider,
} from './motor-provider';
export type {
  MotorProvider,
  MotorProviderOptions,
  MotorState,
  MotorWarning,
  RulesSource,
} from './motor-provider';
export { validateRules } from './rules-validation';
export type { RulesValidation } from './rules-validation';
