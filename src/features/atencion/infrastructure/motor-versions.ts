/**
 * Exposes the active versions of the rules engine and clinical rules set for display outside the
 * clinical core (for example, the Information tab), keeping `core/motor` encapsulated inside
 * `atencion` (NFR3-M6).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { bundledMotorVersion, bundledRulesVersion, getMotorProvider } from '../../../core/motor';

export type RulesEngineVersions = {
  readonly motorVersion: string;
  readonly rulesVersion: string;
};

export const getRulesEngineVersions = (): RulesEngineVersions => {
  const state = getMotorProvider().get();
  return {
    motorVersion: state.status === 'ready' ? state.motor.motorVersion : bundledMotorVersion(),
    rulesVersion: state.status === 'ready' ? state.motor.rulesVersion : bundledRulesVersion(),
  };
};
