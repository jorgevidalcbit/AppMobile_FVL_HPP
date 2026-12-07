/**
 * Unit of work over the SQL port: `BEGIN IMMEDIATE`, the work, then `COMMIT`;
 * any failure (including a full disk during COMMIT) rolls everything back, so
 * a record and its pending operation exist both or none (BR-DB-01, BR-DB-02).
 * Nothing else touches the connection while a transaction is open.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { Tx, UnitOfWork } from '../../../core/database/unit-of-work';
import type { SerializedAccess } from './serialized-access';
import type { SqlDatabase } from './sql-database';
import { toStorageError } from './storage-errors';

const toTx = (database: SqlDatabase): Tx => ({
  exec: async (sql, params = []) => {
    await database.run(sql, params);
  },
  query: (sql, params = []) => database.all(sql, params),
  first: (sql, params = []) => database.first(sql, params),
});

export const createSqliteUnitOfWork = (access: SerializedAccess): UnitOfWork => ({
  run: <T>(work: (tx: Tx) => Promise<T>): Promise<T> =>
    access.exclusive(async (database) => {
      try {
        await database.exec('BEGIN IMMEDIATE');
        const result = await work(toTx(database));
        await database.exec('COMMIT');
        return result;
      } catch (error) {
        // Si BEGIN falló no hay nada que revertir; si COMMIT falló, la transacción sigue abierta.
        await database.exec('ROLLBACK').catch(() => undefined);
        throw toStorageError(error);
      }
    }),
});
