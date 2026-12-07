/**
 * Contracts of the attention feature: storage of the attention and its
 * clinical records. Writes receive the transaction of the caller, so the
 * record and its pending operation are saved together (BR-DB-01).
 *
 * @author Jorge Vidal Orozco
 * @version 1.7.0
 */

import type { Reader, Tx } from '../../../core/database/unit-of-work';
import type {
  ActivationEvent,
  Attention,
  AuditEntry,
  ContactEvent,
  MeasurementEvent,
  StartEvent,
  TreatmentEvent,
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
  // Activaciones del equipo (HU-11), de la primera a la última. Toda operación lleva todas.
  readonly activationEvents: readonly ActivationEvent[];
  // Contactos con el Hospital Padrino (HU-13), del primero al último. Toda operación lleva todos.
  readonly contactEvents: readonly ContactEvent[];
  // Pasos A-B-C y medicamentos (HU-14), del primero al último, con sus anulaciones. Toda operación los lleva todos.
  readonly treatmentEvents: readonly TreatmentEvent[];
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

// Guardado de la activación del equipo (HU-11): el evento con su detalle, la auditoría del líder si
// cambió y el nuevo número de revisión, que se escriben juntos.
export type ActivationWrite = {
  readonly attentionId: string;
  // Revisión local con la que se leyó la atención: control optimista.
  readonly expectedRevision: number;
  readonly nextStep: string | null;
  readonly event: ActivationEvent;
  readonly audits: readonly AuditEntry[];
};

// Guardado de un contacto con el Hospital Padrino (HU-13): el evento y el nuevo número de revisión,
// que se escriben juntos.
export type ContactWrite = {
  readonly attentionId: string;
  // Revisión local con la que se leyó la atención: control optimista.
  readonly expectedRevision: number;
  readonly nextStep: string | null;
  readonly event: ContactEvent;
};

// Guardado de uno o más eventos de los pasos A a E y de segunda línea (HU-14 a HU-16): registros o una
// anulación y el nuevo número de revisión, que se escriben juntos y en el orden dado. `nextStep` deja la
// atención en P-08 o P-09.
export type TreatmentWrite = {
  readonly attentionId: string;
  // Revisión local con la que se leyó la atención: control optimista.
  readonly expectedRevision: number;
  readonly nextStep: string | null;
  readonly events: readonly TreatmentEvent[];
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
  // Cadena de eventos de activación del equipo (el original y sus correcciones), en orden de inserción
  // (a lo más `MAX_ACTIVATION_EVENTS`).
  readonly activationChainOf: (
    reader: Reader,
    attentionId: string,
  ) => Promise<readonly ActivationEvent[]>;
  // Igual que `appendMeasurement`: sube la revisión solo si sigue siendo `expectedRevision`, guarda el
  // evento, su detalle y la auditoría (no hace COMMIT). Si otra escritura cambió la atención, lanza `storage`.
  readonly appendActivation: (tx: Tx, write: ActivationWrite) => Promise<void>;
  // Contactos con el Hospital Padrino en orden de inserción (a lo más `MAX_CONTACT_EVENTS`).
  readonly contactsOf: (reader: Reader, attentionId: string) => Promise<readonly ContactEvent[]>;
  // Igual que `appendActivation`: sube la revisión solo si sigue siendo `expectedRevision` y guarda el
  // evento (no hace COMMIT). Si otra escritura cambió la atención, lanza `storage`.
  readonly appendContact: (tx: Tx, write: ContactWrite) => Promise<void>;
  // Eventos de los pasos A-B-C en orden de inserción (a lo más `MAX_TREATMENT_EVENTS`).
  readonly treatmentsOf: (
    reader: Reader,
    attentionId: string,
  ) => Promise<readonly TreatmentEvent[]>;
  // Igual que `appendContact`: sube la revisión solo si sigue siendo `expectedRevision` y guarda el
  // evento (no hace COMMIT). Si otra escritura cambió la atención o la anulación no señala un registro
  // vigente, lanza `storage` y no queda nada.
  readonly appendTreatment: (tx: Tx, write: TreatmentWrite) => Promise<void>;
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
