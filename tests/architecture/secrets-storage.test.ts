/**
 * Architecture test (CA-E05.5): session tokens, the installation API key and the PIN verifier live
 * only in the system secure store. It checks the SQLite schema (no column is meant to hold a
 * secret), dumps every row of a database filled with clinical data to prove that synthetic secrets
 * saved in the secure store never reach it, and checks that the safe log drops them by construction.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { createAppError } from '../../src/core/errors/app-error';
import { createSafeLogger, toSafeFields } from '../../src/core/errors/safe-log';
import { createInstallationKeyStore } from '../../src/core/security/installation-key-store';
import { createSecurePinStore } from '../../src/features/authentication/infrastructure/secure-pin-store';
import { createSecureTokenStore } from '../../src/features/authentication/infrastructure/secure-token-store';
import { runMigrations } from '../../src/features/offline/infrastructure/migrations';
import { OFFLINE_MIGRATIONS } from '../../src/features/offline/infrastructure/offline-migrations';
import type { SqlDatabase } from '../../src/features/offline/infrastructure/sql-database';
import { createFakeSecureStorage, verifierFor } from '../support/fakes';
import { bodyFor } from '../support/sync-setup';
import { insertAttention, insertOutboxRow } from '../support/schema';
import { createSqliteDouble } from '../support/sqlite-double';

// Valores sintéticos con la forma de los reales (un JWT supera con holgura los 64 caracteres del registro).
const ACCESS_TOKEN = `eyJhbGciOiJSUzI1NiJ9.${'a'.repeat(120)}.firma-acceso-sintetica`;
const REFRESH_TOKEN = `eyJhbGciOiJSUzI1NiJ9.${'r'.repeat(120)}.firma-refresco-sintetica`;
const API_KEY = `fvl_live_${'k'.repeat(40)}`;
const SECRETS = [ACCESS_TOKEN, REFRESH_TOKEN, API_KEY] as const;
const PIN_VERIFIER = verifierFor('4831');

// Nombres de columna que delatarían un secreto guardado en SQLite.
const SECRET_COLUMN =
  /token|api_?key|secret|password|passwd|pin(_|$)|salt|credential|authorization|bearer/i;

const openMigrated = async (): Promise<SqlDatabase> => {
  const database = await createSqliteDouble().open('secrets.db');
  await runMigrations(database, OFFLINE_MIGRATIONS, () => 1);
  return database;
};

const tablesOf = async (database: SqlDatabase): Promise<string[]> =>
  (
    await database.all<{ readonly name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )
  ).map((row) => row.name);

const dumpOf = async (database: SqlDatabase): Promise<string> => {
  const rows: unknown[] = [];
  for (const table of await tablesOf(database)) {
    rows.push(...(await database.all(`SELECT * FROM ${table}`)));
  }
  return JSON.stringify(rows);
};

const fillSecureStorage = async () => {
  const storage = createFakeSecureStorage();
  await createSecureTokenStore(storage).save({
    accessToken: ACCESS_TOKEN,
    refreshToken: REFRESH_TOKEN,
    expiresAt: 1_900_000_000_000,
  });
  await createInstallationKeyStore(storage).save(API_KEY);
  const pinStore = createSecurePinStore(storage);
  await pinStore.saveVerifier(PIN_VERIFIER);
  await pinStore.saveFailedAttempts(2);
  await pinStore.saveLockedUntil(1_900_000_031_000);
  return storage;
};

describe('SQLite schema', () => {
  it('has no column meant to hold a token, a key, a password or a PIN', async () => {
    const database = await openMigrated();
    const offending: string[] = [];
    for (const table of await tablesOf(database)) {
      const columns = await database.all<{ readonly name: string }>(`PRAGMA table_info(${table})`);
      for (const { name } of columns) {
        if (SECRET_COLUMN.test(name)) {
          offending.push(`${table}.${name}`);
        }
      }
    }
    expect(offending).toEqual([]);
  });

  it('has no table named after a secret', async () => {
    const database = await openMigrated();
    expect((await tablesOf(database)).filter((table) => SECRET_COLUMN.test(table))).toEqual([]);
  });

  it('does not keep the auth session or the PIN in any table', async () => {
    const tables = await tablesOf(await openMigrated());
    expect(tables.filter((table) => /auth|session|login|pin/i.test(table))).toEqual([]);
  });
});

describe('secrets and the local database', () => {
  it('keeps the synthetic secrets in the secure store, where the app looks for them', async () => {
    const storage = await fillSecureStorage();
    const stored = [...storage.values.values()].join('|');
    for (const secret of SECRETS) {
      expect(stored).toContain(secret);
    }
    expect([...storage.values.keys()].sort()).toEqual([
      'fvl.auth.access-token',
      'fvl.auth.expires-at',
      'fvl.auth.refresh-token',
      'fvl.installation-api-key',
      'fvl.pin.failed-attempts',
      'fvl.pin.locked-until',
      'fvl.pin.verifier',
    ]);
  });

  it('never writes them to a database filled with clinical data and pending operations', async () => {
    await fillSecureStorage();
    const database = await openMigrated();
    await insertAttention(database, 'att-1');
    await insertOutboxRow(database, 'op-1', {
      attention_id: 'att-1',
      payload: JSON.stringify(bodyFor('att-1', 2)),
    });
    const dump = await dumpOf(database);
    expect(dump).toContain('att-1');
    for (const secret of SECRETS) {
      expect(dump).not.toContain(secret);
    }
    expect(dump).not.toContain(PIN_VERIFIER.hash);
    expect(dump).not.toContain(PIN_VERIFIER.salt);
  });

  it('does not store the user id with the PIN: the verifier carries salt, hash and date only', () => {
    expect(Object.keys(PIN_VERIFIER).sort()).toEqual(['createdAt', 'hash', 'salt']);
  });
});

describe('safe log', () => {
  const collect = () => {
    const lines: string[] = [];
    return { lines, logger: createSafeLogger((line) => lines.push(line)) };
  };

  it('drops tokens, keys and PIN data passed under any field name', () => {
    const { lines, logger } = collect();
    logger.error({
      code: 'unauthorized',
      accessToken: ACCESS_TOKEN,
      refreshToken: REFRESH_TOKEN,
      apiKey: API_KEY,
      authorization: `Bearer ${ACCESS_TOKEN}`,
      pin: '4831',
      verifier: PIN_VERIFIER,
    });
    const output = lines.join('\n');
    expect(JSON.parse(output)).toEqual({ level: 'error', code: 'unauthorized' });
    for (const secret of SECRETS) {
      expect(output).not.toContain(secret);
    }
  });

  it('drops a token even under an allowed field: it is longer than a technical identifier', () => {
    for (const field of ['component', 'operation', 'code', 'status'] as const) {
      expect(toSafeFields({ [field]: ACCESS_TOKEN })).toEqual({});
      expect(toSafeFields({ [field]: `Bearer ${ACCESS_TOKEN}` })).toEqual({});
      expect(toSafeFields({ [field]: API_KEY.repeat(2) })).toEqual({});
    }
  });

  it('logs only the code of an error whose message carries a token', () => {
    const { lines, logger } = collect();
    logger.storageFailure(
      'token-store',
      createAppError('storage', `fallo con ${ACCESS_TOKEN} y ${REFRESH_TOKEN}`),
      12,
    );
    const output = lines.join('\n');
    expect(JSON.parse(output)).toEqual({
      level: 'error',
      code: 'storage',
      component: 'token-store',
      durationMs: 12,
    });
    for (const secret of SECRETS) {
      expect(output).not.toContain(secret);
    }
  });

  it('logs a plain error as unknown, without its message or stack', () => {
    const { lines, logger } = collect();
    logger.storageFailure('pin-store', new Error(`PIN 4831 y ${API_KEY}`));
    const output = lines.join('\n');
    expect(JSON.parse(output)).toEqual({ level: 'error', code: 'unknown', component: 'pin-store' });
    expect(output).not.toContain('4831');
    expect(output).not.toContain(API_KEY);
  });
});
