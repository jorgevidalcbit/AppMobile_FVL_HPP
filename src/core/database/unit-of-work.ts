/**
 * Transactional unit of work: everything done inside `run` is committed
 * together or rolled back together. It is the port that guarantees that a
 * record and its pending operation exist both or none (BR-DB-01).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

export type TxValue = string | number | null;

// Acceso SQL dentro de una transacción; todas las sentencias son parametrizadas.
export type Tx = {
  readonly exec: (sql: string, params?: readonly TxValue[]) => Promise<void>;
  readonly query: <R>(sql: string, params?: readonly TxValue[]) => Promise<R[]>;
  readonly first: <R>(sql: string, params?: readonly TxValue[]) => Promise<R | null>;
};

// Solo lectura: lo mismo dentro de una transacción que fuera de ella.
export type Reader = Pick<Tx, 'query' | 'first'>;

export type UnitOfWork = {
  readonly run: <T>(work: (tx: Tx) => Promise<T>) => Promise<T>;
};
