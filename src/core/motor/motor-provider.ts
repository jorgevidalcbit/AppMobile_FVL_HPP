/**
 * Delivers the engine (E-08, CA-E08.7). It reads the rules from ordered sources, validates each
 * one and uses the first valid set. The last valid set is remembered: if a newer source later
 * fails, the app keeps working with it and the problem is reported (no clinical data in the
 * report). If no source is valid the state is `unavailable`: the app decides nothing and warns
 * instead of using half the values (fail closed, RNF-18).
 *
 * The bundled rules are read with `require` inside the source function, so the 230 KB JSON is
 * read and validated the first time something asks for the engine and not when the app opens.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { createMotorAdapter } from './motor-adapter';
import type { MotorPort } from './motor-port';
import { validateRules } from './rules-validation';

export type RulesSource = {
  readonly name: string;
  // Devuelve el JSON de reglas; puede lanzar (archivo ilegible, descarga incompleta).
  readonly load: () => unknown;
};

export type MotorState =
  | { readonly status: 'ready'; readonly motor: MotorPort }
  | { readonly status: 'unavailable'; readonly problems: readonly string[] };

export type MotorWarning = { readonly source: string; readonly problems: readonly string[] };

export type MotorProvider = {
  // Primera vez: carga y valida; después devuelve lo mismo hasta `reload`.
  readonly get: () => MotorState;
  // Vuelve a leer las fuentes (cuando llegue una versión nueva de reglas). Nunca empeora: si ninguna sirve, queda la última válida.
  readonly reload: () => MotorState;
};

export type MotorProviderOptions = {
  // De la más nueva a la más antigua.
  readonly sources: readonly RulesSource[];
  readonly motorVersion: string;
  readonly onWarning?: (warning: MotorWarning) => void;
};

export const createMotorProvider = ({
  sources,
  motorVersion,
  onWarning,
}: MotorProviderOptions): MotorProvider => {
  let current: MotorState | null = null;
  let lastValid: MotorPort | null = null;

  const warn = (warning: MotorWarning): void => {
    try {
      onWarning?.(warning);
    } catch {
      // Avisar es un favor: nunca debe impedir que el motor se entregue.
    }
  };

  const resolve = (): MotorState => {
    const failures: string[] = [];
    for (const source of sources) {
      let raw: unknown;
      try {
        raw = source.load();
      } catch {
        failures.push(`${source.name}: no se pudo leer.`);
        warn({ source: source.name, problems: ['No se pudo leer el conjunto de reglas.'] });
        continue;
      }
      const result = validateRules(raw);
      if (result.ok) {
        lastValid = createMotorAdapter(result.rules, motorVersion);
        return { status: 'ready', motor: lastValid };
      }
      failures.push(...result.problems.map((problem) => `${source.name}: ${problem}`));
      warn({ source: source.name, problems: result.problems });
    }
    return lastValid === null
      ? { status: 'unavailable', problems: failures }
      : { status: 'ready', motor: lastValid };
  };

  return {
    get: () => {
      current ??= resolve();
      return current;
    },
    reload: () => {
      current = resolve();
      return current;
    },
  };
};

// Fuente empaquetada con la app: la copia del motor (`engine/`).
export const BUNDLED_RULES_SOURCE: RulesSource = {
  name: 'empaquetada',
  load: () => require('./engine/reglas/reglas_hpp.json') as unknown,
};

export const bundledMotorVersion = (): string =>
  (require('./engine/VERSION.json') as { motorVersion: string }).motorVersion;

export const bundledRulesVersion = (): string =>
  (require('./engine/VERSION.json') as { rulesVersion: string }).rulesVersion;

let bundled: MotorProvider | null = null;

// Proveedor de la app: hoy solo la fuente empaquetada (HU-24 agregará versiones descargadas delante).
export const getMotorProvider = (): MotorProvider => {
  bundled ??= createMotorProvider({
    sources: [BUNDLED_RULES_SOURCE],
    motorVersion: bundledMotorVersion(),
  });
  return bundled;
};
