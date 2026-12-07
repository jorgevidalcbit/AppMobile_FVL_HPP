#!/usr/bin/env node
/**
 * Copies the rules engine of `motor_reglas_hpp` into `src/core/motor/engine/` (E-08, D3-01, D3-02).
 *
 *   node scripts/sync-motor.mjs            copy the engine and write VERSION.json
 *   node scripts/sync-motor.mjs --check    write nothing; exit 1 if the copy differs from the source
 *   node scripts/sync-motor.mjs --source <dir>   use another source folder
 *
 * The source folder is `../motor_reglas_hpp` (next to this repository) or `MOTOR_REGLAS_DIR`.
 * Files are copied byte for byte: the copy is never edited by hand. VERSION.json holds the version
 * of the engine, the version of the rules set and the SHA-256 of each copied file, with no dates, so
 * the same source always gives the same VERSION.json.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TARGET = path.join(ROOT, 'src', 'core', 'motor', 'engine');

// Archivo del origen → archivo de la copia.
const FILES = [
  ['src/condiciones.ts', 'condiciones.ts'],
  ['src/derivadas.ts', 'derivadas.ts'],
  ['src/escenarios.ts', 'escenarios.ts'],
  ['src/grafo.ts', 'grafo.ts'],
  ['src/motor.ts', 'motor.ts'],
  ['src/tipos.ts', 'tipos.ts'],
  ['src/validador.ts', 'validador.ts'],
  ['reglas/reglas_hpp.json', 'reglas/reglas_hpp.json'],
  ['reglas/escenarios_hpp.json', 'reglas/escenarios_hpp.json'],
];

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const sourceFlag = argv.indexOf('--source');
const source = path.resolve(
  sourceFlag >= 0 && argv[sourceFlag + 1]
    ? argv[sourceFlag + 1]
    : (process.env.MOTOR_REGLAS_DIR ?? path.join(ROOT, '..', 'motor_reglas_hpp')),
);

const sha256 = (buffer) => createHash('sha256').update(buffer).digest('hex');

if (!existsSync(source)) {
  console.error(`No se encontró el motor en ${source}. Use --source o MOTOR_REGLAS_DIR.`);
  process.exit(2);
}

const packageJson = JSON.parse(readFileSync(path.join(source, 'package.json'), 'utf8'));
const rules = JSON.parse(readFileSync(path.join(source, 'reglas', 'reglas_hpp.json'), 'utf8'));

const files = {};
const contents = new Map();
for (const [from, to] of FILES) {
  const buffer = readFileSync(path.join(source, from));
  contents.set(to, buffer);
  files[to] = sha256(buffer);
}

const version = {
  motorVersion: packageJson.version,
  rulesVersion: rules.parametros.version,
  source: 'motor_reglas_hpp',
  files,
};
const versionText = `${JSON.stringify(version, null, 2)}\n`;

if (check) {
  const differences = [];
  for (const [to, buffer] of contents) {
    const target = path.join(TARGET, to);
    if (!existsSync(target) || !readFileSync(target).equals(buffer)) {
      differences.push(to);
    }
  }
  const versionPath = path.join(TARGET, 'VERSION.json');
  if (!existsSync(versionPath) || readFileSync(versionPath, 'utf8') !== versionText) {
    differences.push('VERSION.json');
  }
  if (differences.length > 0) {
    console.error(`La copia del motor difiere del origen: ${differences.join(', ')}`);
    process.exit(1);
  }
  console.log(`La copia del motor coincide con el origen (reglas ${version.rulesVersion}).`);
} else {
  for (const [to, buffer] of contents) {
    const target = path.join(TARGET, to);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, buffer);
  }
  writeFileSync(path.join(TARGET, 'VERSION.json'), versionText);
  console.log(
    `Motor ${version.motorVersion} copiado (reglas ${version.rulesVersion}, ${contents.size} archivos).`,
  );
}
