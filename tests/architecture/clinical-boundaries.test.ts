/**
 * @jest-environment node
 *
 * Architecture test: lints example files with the real ESLint configuration
 * (through its command line, so Jest does not have to load the flat config)
 * and checks that a clinical module cannot import another one, that the core
 * `atencion` cannot import a clinical module, and that a clinical module may
 * import the core. It also checks that only the two sanctioned files may use
 * the console. It also checks that the rules engine is used only by `application` and
 * `infrastructure` of the core (NFR3-M6).
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '../..');
const FEATURES = path.join(ROOT, 'src/features');
const ESLINT_BIN = path.join(ROOT, 'node_modules', 'eslint', 'bin', 'eslint.js');
const SCRATCH = '__architecture__';
const IMPORT_ZONES = 'import/no-restricted-paths';

type Finding = { readonly ruleId: string | null; readonly message: string };

const EXAMPLE_FEATURES = ['manejo', 'evaluacion', 'atencion', 'dashboard'] as const;

// Carpetas de prueba dentro de las capas del núcleo: se limpian al terminar.
const LAYER_SCRATCH = ['application', 'presentation'].map((layer) =>
  path.join(FEATURES, 'atencion', layer, SCRATCH),
);

const writeAt = (folder: string, name: string, source: string): string => {
  const file = path.join(folder, name);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, source);
  return file;
};

const write = (feature: string, name: string, source: string): string =>
  writeAt(path.join(FEATURES, feature, SCRATCH), name, source);

const lint = (file: string, rule: string): string[] => {
  const run = spawnSync(
    process.execPath,
    [ESLINT_BIN, '--no-warn-ignored', '--format', 'json', file],
    { cwd: ROOT, encoding: 'utf8' },
  );
  const [result] = JSON.parse(run.stdout) as { messages: Finding[] }[];
  // La regla antepone «Unexpected path … imported in restricted zone.» al texto que se escribió.
  return (result?.messages ?? [])
    .filter((m) => m.ruleId === rule)
    .map((m) => m.message.replace(/^Unexpected path "[^"]*" imported in restricted zone\.\s*/, ''));
};

jest.setTimeout(120_000);

afterAll(() => {
  for (const feature of EXAMPLE_FEATURES) {
    const folder = path.join(FEATURES, feature);
    rmSync(path.join(folder, SCRATCH), { recursive: true, force: true });
    // Una feature que solo existía por esta prueba se retira para no dejar carpetas vacías.
    if (readdirSync(folder).length === 0) {
      rmdirSync(folder);
    }
  }
  for (const folder of LAYER_SCRATCH) {
    rmSync(folder, { recursive: true, force: true });
  }
});

describe('clinical module boundaries', () => {
  it('forbids a clinical module from importing another clinical module', () => {
    write('evaluacion', 'shared.ts', 'export const value = 1;\n');
    const file = write(
      'manejo',
      'uses-evaluacion.ts',
      "import { value } from '../../evaluacion/__architecture__/shared';\n\nexport const doubled = value * 2;\n",
    );
    expect(lint(file, IMPORT_ZONES)).toEqual([
      'Un módulo clínico no puede importar a otro; lo compartido va en el núcleo atencion.',
    ]);
  });

  it('forbids the core from importing a clinical module', () => {
    write('manejo', 'shared.ts', 'export const value = 1;\n');
    const file = write(
      'atencion',
      'uses-manejo.ts',
      "import { value } from '../../manejo/__architecture__/shared';\n\nexport const copy = value;\n",
    );
    expect(lint(file, IMPORT_ZONES)).toEqual([
      'El núcleo atencion no puede importar módulos clínicos.',
    ]);
  });

  it('lets a clinical module import the core', () => {
    write('atencion', 'shared.ts', 'export const value = 1;\n');
    const file = write(
      'manejo',
      'uses-atencion.ts',
      "import { value } from '../../atencion/__architecture__/shared';\n\nexport const copy = value;\n",
    );
    expect(lint(file, IMPORT_ZONES)).toEqual([]);
  });
});

describe('rules engine boundary (NFR3-M6)', () => {
  const MOTOR_MESSAGE =
    'Solo application e infrastructure de atencion pueden usar el motor de reglas; el resto usa el servicio de la atención.';
  const IMPORT_MOTOR =
    "import { getMotorProvider } from '../../../core/motor';\n\nexport const provider = getMotorProvider;\n";

  it('forbids a clinical module from importing the engine', () => {
    const file = write('evaluacion', 'uses-motor.ts', IMPORT_MOTOR);
    expect(lint(file, IMPORT_ZONES)).toEqual([MOTOR_MESSAGE]);
  });

  it('forbids any other feature from importing the engine', () => {
    const file = write('dashboard', 'uses-motor.ts', IMPORT_MOTOR);
    expect(lint(file, IMPORT_ZONES)).toEqual([MOTOR_MESSAGE]);
  });

  it('forbids the screens of the core from importing the engine', () => {
    const file = writeAt(
      path.join(FEATURES, 'atencion', 'presentation', SCRATCH),
      'uses-motor.ts',
      "import { getMotorProvider } from '../../../../core/motor';\n\nexport const provider = getMotorProvider;\n",
    );
    expect(lint(file, IMPORT_ZONES)).toEqual([MOTOR_MESSAGE]);
  });

  it('lets the application of the core import the engine', () => {
    const file = writeAt(
      path.join(FEATURES, 'atencion', 'application', SCRATCH),
      'uses-motor.ts',
      "import type { MotorPort } from '../../../../core/motor';\n\nexport type Port = MotorPort;\n",
    );
    expect(lint(file, IMPORT_ZONES)).toEqual([]);
  });
});

describe('console use', () => {
  it('is forbidden in ordinary files', () => {
    const file = write('atencion', 'logs.ts', "console.warn('x');\n\nexport {};\n");
    expect(lint(file, 'no-console')).toHaveLength(1);
  });
});
