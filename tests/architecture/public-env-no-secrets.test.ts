/**
 * @jest-environment node
 *
 * Architecture test: every `EXPO_PUBLIC_*` variable ends up inside the app binary, so none of them
 * can carry a key, a token, a password or a secret. It checks the names the code reads and the ones
 * the `.env.example` template declares, that the template values look like plain configuration
 * (no PEM block, no JWT, no long opaque string), that the app has no library to sign tokens (the
 * private signing key lives only in `Back_FVL_Login`), and that `.gitignore` keeps ignoring `.env`
 * and key files.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '../..');

// Nombres que delatarían un secreto dentro del binario. `API_HOST` y `API_PATH_PREFIX` no coinciden.
const SECRET_NAME = /secret|password|passwd|private|token|api_?key|credential|bearer|signing/i;

// Valores que no son configuración: bloque PEM, JWT (tres segmentos base64url) o cadena opaca larga.
const PEM_BLOCK = /-----BEGIN [A-Z ]+-----/;
const JWT_SHAPE = /\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]*/;
const LONG_OPAQUE = /^[A-Za-z0-9+/_=-]{40,}$/;

const sourceFiles = (folder: string): string[] =>
  readdirSync(folder).flatMap((entry) => {
    const full = path.join(folder, entry);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(entry) ? [full] : [];
  });

const readText = (relative: string): string => readFileSync(path.join(ROOT, relative), 'utf8');

const publicNamesRead = (): string[] => {
  const names = new Set<string>();
  for (const folder of ['src', 'app']) {
    for (const file of sourceFiles(path.join(ROOT, folder))) {
      for (const match of readFileSync(file, 'utf8').matchAll(/EXPO_PUBLIC_[A-Z0-9_]+/g)) {
        names.add(match[0]);
      }
    }
  }
  return [...names].sort();
};

const templateEntries = (): { readonly name: string; readonly value: string }[] =>
  readText('.env.example')
    .split('\n')
    .map((line) => /^\s*(EXPO_PUBLIC_[A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line))
    .filter((match): match is RegExpExecArray => match !== null)
    .map((match) => ({ name: match[1] ?? '', value: match[2] ?? '' }));

describe('public environment variables', () => {
  it('are read by the code under at least one expected name', () => {
    expect(publicNamesRead()).toEqual(
      expect.arrayContaining(['EXPO_PUBLIC_API_HOST', 'EXPO_PUBLIC_APP_ENV']),
    );
  });

  it('have no name that suggests a secret in the code', () => {
    expect(publicNamesRead().filter((name) => SECRET_NAME.test(name))).toEqual([]);
  });

  it('have no name that suggests a secret in the .env.example template', () => {
    const names = templateEntries().map((entry) => entry.name);

    expect(names.length).toBeGreaterThan(0);
    expect(names.filter((name) => SECRET_NAME.test(name))).toEqual([]);
  });

  it('have template values that are plain configuration', () => {
    const offending = templateEntries()
      .filter(
        ({ value }) => PEM_BLOCK.test(value) || JWT_SHAPE.test(value) || LONG_OPAQUE.test(value),
      )
      .map(({ name }) => name);

    expect(offending).toEqual([]);
  });

  it('keep any PEM block out of the whole template, even in comments', () => {
    expect(PEM_BLOCK.test(readText('.env.example'))).toBe(false);
  });
});

describe('signing keys in the app', () => {
  it('has no dependency that signs tokens or handles private keys', () => {
    const manifest = JSON.parse(readText('package.json')) as {
      readonly dependencies?: Record<string, string>;
      readonly devDependencies?: Record<string, string>;
    };
    const installed = Object.keys({ ...manifest.dependencies, ...manifest.devDependencies });

    expect(
      installed.filter((name) => /^(jsonwebtoken|jose|node-forge|jwt-encode)$/.test(name)),
    ).toEqual([]);
  });

  it('keeps .gitignore ignoring env files and key material', () => {
    const lines = readText('.gitignore')
      .split('\n')
      .map((line) => line.trim());

    for (const required of ['.env', '.env.*', '!.env.example', '*.pem', '*.key', '*.asc']) {
      expect(lines).toContain(required);
    }
  });
});
