/**
 * Contracts of the attention feature: storage of the attention and its
 * clinical records. Writes receive the transaction of the caller, so the
 * record and its pending operation are saved together (BR-DB-01).
 *
 * @author Jorge Vidal Orozco
 * @version 1.2.0
 */

import type { Reader, Tx } from '../../../core/database/unit-of-work';
import type {
  Attention,
  AuditEntry,
  MeasurementEvent,
  StartEvent,
  VisitStateChange,
} from '../domain';

export type NewAttentionRecords = {
  readonly attention: Attention;
  // Primer cambio de estado de la visita (`ord = 1`, `OPEN`).
  readonly stateChange: VisitStateChange;
  readonly startEvent: StartEvent;
};

// Todo lo que el cuerpo de la operación necesita saber de una atención (cuerpo completo, BR-SYNC-03).
export type AttentionRecords = {
  readonly attention: Attention;
  readonly stateChanges: readonly VisitStateChange[];
  readonly startEvents: readonly StartEvent[];
  readonly auditEntries: readonly AuditEntry[];
  // Evaluaciones confirmadas (HU-03). Toda operación lleva todas (D3-22): sin ellas, editar los
  // datos de la paciente después de medir enviaría un cuerpo sin mediciones.
  readonly measurementEvents: readonly MeasurementEvent[];
};

// Guardado de los datos de la paciente: la corrección del inicio, sus registros de auditoría y el
// nuevo número de revisión, que se escriben juntos.
export type PatientDataWrite = {
  readonly attentionId: string;
  // Revisión local con la que se leyó la atención: control optimista.
  readonly expectedRevision: number;
  readonly nextStep: string | null;
  readonly correction: StartEvent;
  readonly audits: readonly AuditEntry[];
};

// Guardado de una evaluación confirmada: el evento de medición con su detalle y el nuevo número
// de revisión, que se escriben juntos (CA-03.12).
export type MeasurementWrite = {
  readonly attentionId: string;
  // Revisión local con la que se leyó la atención: control optimista.
  readonly expectedRevision: number;
  // Pantalla que decidió el motor al confirmar (D3-19).
  readonly nextStep: string | null;
  readonly measurement: MeasurementEvent;
};

// Cierre de la atención con resultado «No cumple» (HU-04): el nuevo estado, la hora de cierre, el
// paso final y el nuevo número de revisión, que se escriben juntos.
export type ClosureWrite = {
  readonly attentionId: string;
  // Revisión local con la que se leyó la atención: control optimista.
  readonly expectedRevision: number;
  // La atención ya cerrada (estado, hora, paso y revisión siguiente) y el cambio de estado que la cerró.
  readonly closed: Attention;
  readonly stateChange: VisitStateChange;
};

export type AttentionRepository = {
  // Guarda la atención, su primer estado y su evento de inicio con su detalle (no hace COMMIT).
  readonly insertNew: (tx: Tx, records: NewAttentionRecords) => Promise<void>;
  readonly find: (reader: Reader, attentionId: string) => Promise<Attention | null>;
  // Atenciones no cerradas de un usuario, la más reciente primero, con un máximo.
  readonly listOpen: (
    reader: Reader,
    userId: string,
    limit: number,
  ) => Promise<readonly Attention[]>;
  readonly startEventOf: (reader: Reader, attentionId: string) => Promise<StartEvent | null>;
  readonly stateChangesOf: (
    reader: Reader,
    attentionId: string,
  ) => Promise<readonly VisitStateChange[]>;
  // Cadena completa de eventos de inicio (el original y sus correcciones), en orden de inserción.
  readonly startChainOf: (reader: Reader, attentionId: string) => Promise<readonly StartEvent[]>;
  // Registros de auditoría de la atención, en orden de inserción.
  readonly auditEntriesOf: (reader: Reader, attentionId: string) => Promise<readonly AuditEntry[]>;
  // Sube la revisión (solo si sigue siendo `expectedRevision`), guarda la corrección con su detalle y
  // la auditoría (no hace COMMIT). Si otra escritura cambió la atención, lanza `storage` y no queda nada.
  readonly appendPatientData: (tx: Tx, write: PatientDataWrite) => Promise<void>;
  // Mediciones de la atención en orden de inserción (a lo más `MAX_MEASUREMENTS`).
  readonly measurementsOf: (
    reader: Reader,
    attentionId: string,
  ) => Promise<readonly MeasurementEvent[]>;
  // Igual que `appendPatientData`: sube la revisión solo si sigue siendo `expectedRevision`, guarda el
  // evento y su detalle (no hace COMMIT). Si otra escritura cambió la atención, lanza `storage`.
  readonly appendMeasurement: (tx: Tx, write: MeasurementWrite) => Promise<void>;
  // Cierra la atención (solo si sigue en `expectedRevision` y abierta) y agrega el cambio de estado
  // (no hace COMMIT). Si otra escritura cambió la atención, lanza `storage` y no queda nada.
  readonly appendClosure: (tx: Tx, write: ClosureWrite) => Promise<void>;
};

// Lo que la atención le pide a la cola: una operación con el cuerpo completo ya armado (BR-SYNC-03).
export type AttentionChange = {
  readonly entity: string;
  readonly attentionId: string;
  readonly operation: 'create' | 'update';
  // Cuerpo canónico; se guarda como JSON.
  readonly payload: unknown;
  // `localRevision` de la atención con la que se armó el cuerpo.
  readonly payloadRevision: number;
  readonly fingerprint: string;
};

// Arma la operación de una atención nueva. Es asíncrona (calcula la huella) y por eso corre
// antes de abrir la transacción.
export type ChangePreparer = (records: NewAttentionRecords) => Promise<AttentionChange>;

// Arma la operación de un cambio posterior con el estado local completo ya con la revisión nueva.
export type UpdatePreparer = (records: AttentionRecords) => Promise<AttentionChange>;

// Registra la operación dentro de la transacción recibida.
export type ChangeRecorder = (tx: Tx, change: AttentionChange) => Promise<unknown>;
