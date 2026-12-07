/**
 * Helpers to open the SQLite double at a given schema version and to insert
 * minimal rows, so migration and repository tests start from known states.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { runMigrations } from '../../src/features/offline/infrastructure/migrations';
import { OFFLINE_MIGRATIONS } from '../../src/features/offline/infrastructure/offline-migrations';
import type { SqlDatabase } from '../../src/features/offline/infrastructure/sql-database';
import { createSqliteDouble } from './sqlite-double';

export const migrateUpTo = async (
  database: SqlDatabase,
  version: number,
  now = 1,
): Promise<readonly number[]> =>
  runMigrations(
    database,
    OFFLINE_MIGRATIONS.filter((migration) => migration.version <= version),
    () => now,
  );

export const openAt = async (version: number): Promise<SqlDatabase> => {
  const database = await createSqliteDouble().open('schema.db');
  await migrateUpTo(database, version);
  return database;
};

export const insertAttention = async (
  database: SqlDatabase,
  id: string,
  overrides: Partial<Record<string, string | number | null>> = {},
): Promise<void> => {
  const row = {
    attention_id: id,
    visit_id: `visit-${id}`,
    user_id: 'user-1',
    opened_at: 1_000,
    opened_offset_min: -300,
    visit_state: 'OPEN',
    current_step: 'P01',
    local_revision: 1,
    synced_revision: 0,
    ...overrides,
  };
  const columns = Object.keys(row);
  await database.run(
    `INSERT INTO attention (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
    Object.values(row),
  );
};

export const insertOutboxRow = async (
  database: SqlDatabase,
  id: string,
  overrides: Partial<Record<string, string | number | null>> = {},
): Promise<void> => {
  const row = {
    id,
    entity: 'hpp-attention',
    operation: 'create',
    payload: '{}',
    idempotency_key: `key-${id}`,
    status: 'pending',
    created_at: 1,
    next_attempt_at: 1,
    ...overrides,
  };
  const columns = Object.keys(row);
  await database.run(
    `INSERT INTO outbox (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
    Object.values(row),
  );
};

export const columnsOf = async (database: SqlDatabase, table: string): Promise<string[]> =>
  (await database.all<{ readonly name: string }>(`PRAGMA table_info(${table})`)).map(
    (column) => column.name,
  );
