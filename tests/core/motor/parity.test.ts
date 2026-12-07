/**
 * Parity of the copy of the engine with `motor_reglas_hpp` (E-08, CA-E08.2, RNF-29): the 23
 * scenarios pass without changes, the copy is byte for byte the source when the source is next to
 * this repository, and the port gives the same answer as the engine it wraps.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

import { ejecutarEscenario } from '../../../src/core/motor/engine/escenarios';
import { ENGINE, freshState, loadScenarios, NOW0, PORT } from './support';

const ROOT = path.resolve(__dirname, '../../..');
const SOURCE = process.env.MOTOR_REGLAS_DIR ?? path.resolve(ROOT, '..', 'motor_reglas_hpp');

const scenarios = loadScenarios().escenarios;

describe('parity of the engine copy (CA-E08.2)', () => {
  it('has the 23 scenarios of the engine', () => {
    expect(scenarios).toHaveLength(23);
  });

  it.each(scenarios.map((scenario) => [scenario.id, scenario.nombre]))(
    'scenario %s passes without changes (%s)',
    (id) => {
      const scenario = scenarios.find((item) => item.id === id);
      expect(scenario).toBeDefined();
      if (scenario === undefined) {
        return;
      }
      const result = ejecutarEscenario(ENGINE, scenario);
      expect(result.fallos).toEqual([]);
      expect(result.ok).toBe(true);
    },
  );

  const sourceTest = existsSync(path.join(SOURCE, 'package.json')) ? it : it.skip;
  sourceTest('the copy is identical to the source folder (npm run motor:check)', () => {
    const run = spawnSync(
      process.execPath,
      [path.join(ROOT, 'scripts', 'sync-motor.mjs'), '--check', '--source', SOURCE],
      { encoding: 'utf8' },
    );
    expect(run.stderr).toBe('');
    expect(run.status).toBe(0);
  });

  it('the port answers exactly like the engine it wraps', () => {
    for (const volume of [250, 299, 300, 499, 500, 1499, 1500, 1501, 2000, 2001]) {
      const state = freshState({ volumen_sangrado: volume });
      const direct = ENGINE.evaluar(state, 'P-04', 'confirmar', { registrarHistorial: false });
      const viaPort = PORT.evaluate(state, 'P-04', 'confirmar', { registrarHistorial: false });
      expect(viaPort).toEqual(direct);
    }
  });

  it('the port carries the version of the rules set of the engine', () => {
    expect(PORT.rulesVersion).toBe(ENGINE.cfg.parametros.version);
    expect(PORT.rulesVersion).not.toBe('');
    expect(PORT.newSession({ ahora: NOW0 }).ahora).toBe(NOW0);
  });
});
