/**
 * Registry of the local database schema. Features append their own versions;
 * existing versions are never edited once released. The final list is ordered
 * by version across features, so a feature can place its migration where its
 * foreign keys need it (here, the clinical tables go before the outbox rebuild
 * whose key points at them).
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

import { ATTENTION_MIGRATIONS } from '../../atencion/infrastructure/attention-migrations';
import type { Migration } from './migrations';

const OUTBOX_MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    name: 'create-outbox',
    statements: [
      // `seq` da el orden de llegada: el reloj del teléfono puede cambiar y desordenaría los envíos.
      `CREATE TABLE outbox (
        seq INTEGER PRIMARY KEY,
        id TEXT NOT NULL UNIQUE,
        entity TEXT NOT NULL,
        operation TEXT NOT NULL CHECK (operation IN ('create', 'update', 'delete')),
        payload TEXT NOT NULL,
        idempotency_key TEXT NOT NULL UNIQUE,
        status TEXT NOT NULL CHECK (status IN ('pending', 'sending', 'failed')),
        attempts INTEGER NOT NULL DEFAULT 0,
        last_error TEXT,
        created_at INTEGER NOT NULL,
        next_attempt_at INTEGER NOT NULL
      )`,
      // Sirve a la lectura del lote (status = 'pending' ORDER BY seq) y a los conteos por estado.
      'CREATE INDEX outbox_status_seq ON outbox (status, seq)',
    ],
  },
  {
    version: 3,
    name: 'outbox-v2',
    statements: [
      // La cola crece con el estado `conflict` y los datos de la atención; se reconstruye porque
      // SQLite no permite cambiar un CHECK. Las filas de la v1 no son de ninguna atención.
      `CREATE TABLE outbox_v2 (
        seq INTEGER PRIMARY KEY,
        id TEXT NOT NULL UNIQUE,
        entity TEXT NOT NULL,
        operation TEXT NOT NULL CHECK (operation IN ('create', 'update', 'delete')),
        payload TEXT NOT NULL,
        idempotency_key TEXT NOT NULL UNIQUE,
        status TEXT NOT NULL CHECK (status IN ('pending', 'sending', 'failed', 'conflict')),
        attempts INTEGER NOT NULL DEFAULT 0,
        last_error TEXT,
        created_at INTEGER NOT NULL,
        next_attempt_at INTEGER NOT NULL,
        attention_id TEXT REFERENCES attention (attention_id) ON DELETE CASCADE,
        payload_revision INTEGER NOT NULL DEFAULT 1 CHECK (payload_revision >= 1),
        fingerprint TEXT,
        last_attempt_at INTEGER
      )`,
      `INSERT INTO outbox_v2 (
        seq, id, entity, operation, payload, idempotency_key, status, attempts, last_error,
        created_at, next_attempt_at, attention_id, payload_revision, fingerprint, last_attempt_at
      ) SELECT
        seq, id, entity, operation, payload, idempotency_key, status, attempts, last_error,
        created_at, next_attempt_at, NULL, 1, NULL,
        CASE WHEN attempts = 0 THEN NULL ELSE created_at END
      FROM outbox ORDER BY seq`,
      'DROP TABLE outbox',
      'ALTER TABLE outbox_v2 RENAME TO outbox',
      'CREATE INDEX outbox_status_seq ON outbox (status, seq)',
      // I-O1: por atención, como máximo una `pending`, una `sending` y una `failed` o `conflict`.
      `CREATE UNIQUE INDEX outbox_one_pending ON outbox (attention_id)
        WHERE attention_id IS NOT NULL AND status = 'pending'`,
      `CREATE UNIQUE INDEX outbox_one_sending ON outbox (attention_id)
        WHERE attention_id IS NOT NULL AND status = 'sending'`,
      `CREATE UNIQUE INDEX outbox_one_blocked ON outbox (attention_id)
        WHERE attention_id IS NOT NULL AND status IN ('failed', 'conflict')`,
    ],
  },
];

export const OFFLINE_MIGRATIONS: readonly Migration[] = [
  ...OUTBOX_MIGRATIONS,
  ...ATTENTION_MIGRATIONS,
].sort((first, second) => first.version - second.version);
