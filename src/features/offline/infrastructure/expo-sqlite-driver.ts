/**
 * Adapter of the SQL port over expo-sqlite. The database lives in the app
 * documents directory (`SQLite/`), which the system deletes on uninstall.
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

import { File, Paths } from 'expo-file-system';
import { deleteDatabaseAsync, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import type { SqlDatabase, SqlDriver } from './sql-database';

const adapt = (database: SQLiteDatabase): SqlDatabase => ({
  exec: (sql) => database.execAsync(sql),
  run: async (sql, params = []) => ({
    changes: (await database.runAsync(sql, [...params])).changes,
  }),
  all: (sql, params = []) => database.getAllAsync(sql, [...params]),
  first: (sql, params = []) => database.getFirstAsync(sql, [...params]),
  // withExclusiveTransactionAsync abre otra conexión sin la llave de SQLCipher; por eso no se usa.
  transaction: (task) => database.withTransactionAsync(task),
  close: () => database.closeAsync(),
});

// Misma carpeta que usa expo-sqlite por defecto en iOS (Documents/SQLite) y Android (files/SQLite).
const databaseFile = (name: string): File => new File(Paths.document, 'SQLite', name);

// El archivo principal y los auxiliares del modo WAL se mueven juntos.
const FILE_SUFFIXES = ['', '-wal', '-shm'] as const;

const quarantineName = (name: string, label: string): string => `${name}.quarantine-${label}`;

export const expoSqliteDriver: SqlDriver = {
  open: async (name) => adapt(await openDatabaseAsync(name)),
  exists: async (name) => databaseFile(name).exists,
  remove: (name) => deleteDatabaseAsync(name),
  quarantine: async (name, label) => {
    const target = quarantineName(name, label);
    for (const suffix of FILE_SUFFIXES) {
      const source = databaseFile(`${name}${suffix}`);
      if (source.exists) {
        source.move(databaseFile(`${target}${suffix}`));
      }
    }
    return target;
  },
};
