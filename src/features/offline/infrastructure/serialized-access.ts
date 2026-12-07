/**
 * Serialized access to the single database connection. expo-sqlite shares one
 * connection, so a statement issued by another caller while a transaction is
 * open would run inside it (and be committed or rolled back with it). Here
 * every statement waits its turn, and a transaction holds the line from BEGIN
 * to COMMIT or ROLLBACK.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { createAppError } from '../../../core/errors/app-error';
import type { SqlDatabase } from './sql-database';

export type SerializedAccess = {
  // Conexión para sentencias sueltas: cada una espera a que termine la transacción abierta.
  readonly get: () => Promise<SqlDatabase>;
  // Una tarea con la conexión en exclusiva; dentro de ella se usa solo la conexión recibida.
  readonly exclusive: <T>(task: (database: SqlDatabase) => Promise<T>) => Promise<T>;
};

export const createSerializedAccess = (
  getDatabase: () => Promise<SqlDatabase>,
): SerializedAccess => {
  let tail: Promise<unknown> = Promise.resolve();

  const enqueue = <T>(job: () => Promise<T>): Promise<T> => {
    const result = tail.then(job, job);
    // Un fallo no debe detener la fila: el siguiente trabajo corre igual.
    tail = result.catch(() => undefined);
    return result;
  };

  const queued = (database: SqlDatabase): SqlDatabase => ({
    exec: (sql) => enqueue(() => database.exec(sql)),
    run: (sql, params) => enqueue(() => database.run(sql, params)),
    all: (sql, params) => enqueue(() => database.all(sql, params)),
    first: (sql, params) => enqueue(() => database.first(sql, params)),
    // Las transacciones pasan por la unidad de trabajo, que las ordena con el resto.
    transaction: () =>
      Promise.reject(createAppError('storage', 'Use the unit of work for transactions')),
    close: () => enqueue(() => database.close()),
  });

  return {
    get: async () => queued(await getDatabase()),
    exclusive: (task) =>
      enqueue(async () => {
        const database = await getDatabase();
        return task(database);
      }),
  };
};
