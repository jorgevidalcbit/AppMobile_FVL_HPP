/**
 * Loading of the rules (E-08, CA-E08.7): an invalid set is never used; the app keeps the last valid
 * one and, if there is none, decides nothing and warns. The bundled rules load the first time
 * something asks for the engine.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  BUNDLED_RULES_SOURCE,
  bundledMotorVersion,
  createMotorProvider,
  validateRules,
  type MotorWarning,
  type RulesSource,
} from '../../../src/core/motor';
import { loadRules } from './support';

const source = (name: string, load: () => unknown): RulesSource => ({ name, load });

const problemsOf = (json: unknown): readonly string[] => {
  const result = validateRules(json);
  return result.ok ? [] : result.problems;
};

describe('validateRules (CA-E08.7)', () => {
  it('accepts the bundled rules', () => {
    expect(validateRules(loadRules()).ok).toBe(true);
    expect(validateRules(BUNDLED_RULES_SOURCE.load()).ok).toBe(true);
  });

  it.each([
    ['null', null],
    ['a text', 'reglas'],
    ['a list', []],
    ['an empty object', {}],
  ])('rejects %s', (_name, json) => {
    expect(problemsOf(json).length).toBeGreaterThan(0);
  });

  it('rejects a set with no version of parameters', () => {
    const rules = loadRules() as unknown as { parametros: { version?: string } };
    delete rules.parametros.version;
    expect(problemsOf(rules)).toContain('Falta `parametros` con su versión y sus valores.');
  });

  it('rejects a validation that points at a message that does not exist', () => {
    const rules = loadRules();
    rules.validaciones[0].msg = 'MSG-999';
    expect(problemsOf(rules)).toContain('Una validación no tiene id, tipo o mensaje válidos.');
  });

  it('rejects a rule that points at a screen or a message that does not exist', () => {
    const screen = loadRules();
    screen.reglas[0].pantallaOrigen = 'P-99';
    expect(problemsOf(screen).join(' ')).toContain('apunta a una pantalla que no existe');

    const message = loadRules();
    const rule = message.reglas.find((item) =>
      item.acciones.some((action) => action.tipo === 'alerta'),
    );
    const alert = rule?.acciones.find((action) => action.tipo === 'alerta');
    if (alert?.tipo === 'alerta') {
      alert.msg = 'MSG-999';
    }
    expect(problemsOf(message).join(' ')).toContain('usa un mensaje que no existe');
  });

  it('rejects a rule with an unknown operator and a repeated id', () => {
    const operator = loadRules();
    operator.reglas[0].condicion = { var: 'tas', op: '~=' as never, valor: 1 };
    expect(problemsOf(operator).join(' ')).toContain('no tiene variable u operador válidos');

    const repeated = loadRules();
    repeated.reglas[1].id = repeated.reglas[0].id;
    expect(problemsOf(repeated)).toContain('Una regla no tiene id o su id está repetido.');
  });

  it('rejects a set without screen P-03 or P-04', () => {
    const rules = loadRules();
    rules.pantallas = rules.pantallas.filter((screen) => screen.id !== 'P-04');
    expect(problemsOf(rules).join(' ')).toContain('Falta la pantalla P-04');
  });

  it('rejects a set that looks right but does not block the missing mandatory data', () => {
    const rules = loadRules();
    rules.validaciones = rules.validaciones.filter((validation) => validation.id !== 'VAL-06');
    expect(problemsOf(rules)).toContain(
      'La evaluación de prueba no bloqueó los datos obligatorios faltantes.',
    );
  });

  it('stops listing problems after a limit', () => {
    const rules = loadRules();
    rules.reglas.forEach((rule) => {
      rule.pantallaOrigen = 'P-99';
    });
    expect(problemsOf(rules).length).toBeLessThanOrEqual(20);
  });
});

describe('createMotorProvider (CA-E08.7)', () => {
  const valid = (): unknown => loadRules();
  const invalid = (): unknown => ({ parametros: {} });

  it('loads the rules the first time and only once', () => {
    const load = jest.fn(valid);
    const provider = createMotorProvider({ sources: [source('a', load)], motorVersion: '1' });
    expect(load).not.toHaveBeenCalled();
    const first = provider.get();
    const second = provider.get();
    expect(load).toHaveBeenCalledTimes(1);
    expect(first.status).toBe('ready');
    expect(second).toBe(first);
  });

  it('uses the first valid source and warns about the invalid ones before it', () => {
    const warnings: MotorWarning[] = [];
    const provider = createMotorProvider({
      sources: [source('nueva', invalid), source('vieja', valid)],
      motorVersion: '1',
      onWarning: (warning) => warnings.push(warning),
    });
    const state = provider.get();
    expect(state.status).toBe('ready');
    expect(warnings.map((warning) => warning.source)).toEqual(['nueva']);
  });

  it('keeps the last valid set when a newer source fails later', () => {
    let newer: () => unknown = valid;
    const provider = createMotorProvider({
      sources: [source('nueva', () => newer())],
      motorVersion: '1',
    });
    const first = provider.get();
    newer = invalid;
    const reloaded = provider.reload();
    expect(reloaded.status).toBe('ready');
    expect(
      reloaded.status === 'ready' && first.status === 'ready' && reloaded.motor === first.motor,
    ).toBe(true);
  });

  it('decides nothing when no source is valid', () => {
    const provider = createMotorProvider({
      sources: [source('a', invalid), source('b', () => 'texto')],
      motorVersion: '1',
    });
    const state = provider.get();
    expect(state.status).toBe('unavailable');
    expect(state.status === 'unavailable' && state.problems.length).toBeGreaterThan(0);
  });

  it('treats a source that throws as invalid and warns without data', () => {
    const warnings: MotorWarning[] = [];
    const provider = createMotorProvider({
      sources: [
        source('rota', () => {
          throw new Error('archivo ilegible con volumen 600');
        }),
      ],
      motorVersion: '1',
      onWarning: (warning) => warnings.push(warning),
    });
    expect(provider.get().status).toBe('unavailable');
    expect(JSON.stringify(warnings)).not.toContain('600');
    expect(warnings).toHaveLength(1);
  });

  it('a warning handler that throws does not stop the engine from being delivered', () => {
    const provider = createMotorProvider({
      sources: [source('nueva', invalid), source('vieja', valid)],
      motorVersion: '1',
      onWarning: () => {
        throw new Error('fallo al avisar');
      },
    });
    expect(provider.get().status).toBe('ready');
  });

  it('delivers the version of the rules and of the engine with every motor', () => {
    const provider = createMotorProvider({
      sources: [BUNDLED_RULES_SOURCE],
      motorVersion: bundledMotorVersion(),
    });
    const state = provider.get();
    expect(state.status).toBe('ready');
    if (state.status === 'ready') {
      expect(state.motor.rulesVersion).toBe(loadRules().parametros.version);
      expect(state.motor.motorVersion).toBe(bundledMotorVersion());
    }
  });
});
