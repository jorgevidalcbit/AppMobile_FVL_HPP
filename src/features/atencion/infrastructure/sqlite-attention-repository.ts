/**
 * Attention repository over SQL. Every statement is parameterized and every
 * list has a LIMIT. It stores no identity of the patient: the tables have no
 * column for it.
 *
 * @author Jorge Vidal Orozco
 * @version 1.6.0
 */

import type { Reader, Tx } from '../../../core/database/unit-of-work';
import { createAppError } from '../../../core/errors/app-error';
import {
  isAuditedField,
  isBleedingMethod,
  isBleedingTime,
  isCapillaryRefill,
  isComplexityLevel,
  isConsciousness,
  isConsistentAttention,
  isCause4T,
  isContactReason,
  isMisoprostolRoute,
  isTreatmentItem,
  isHemoglobinState,
  isSkinColor,
  isValidLeader,
  isVisitState,
  MAX_ACTIVATION_EVENTS,
  MAX_CONTACT_EVENTS,
  MAX_MEASUREMENTS,
  MAX_TREATMENT_EVENTS,
  parseIsoDate,
  sortedCauses,
  WEIGHT_HARD_MAX_TENTHS,
  type ActivationEvent,
  type Attention,
  type AuditEntry,
  type Cause4T,
  type ClinicalEvent,
  type ContactEvent,
  type ClinicalEventClass,
  type MeasurementEvent,
  type StartEvent,
  type TreatmentEvent,
  type VisitStateChange,
} from '../domain';
import type { AttentionRepository } from '../application/ports';

type AttentionRow = {
  readonly attention_id: string;
  readonly visit_id: string;
  readonly user_id: string;
  readonly opened_at: number;
  readonly opened_offset_min: number;
  readonly closed_at: number | null;
  readonly closed_offset_min: number | null;
  readonly visit_state: string;
  readonly current_step: string | null;
  readonly local_revision: number;
  readonly synced_revision: number;
  readonly server_version: string | null;
  readonly conflict_server_version: string | null;
  readonly conflict_summary: string | null;
};

type StartRow = {
  readonly recorded_seq: number;
  readonly event_id: string;
  readonly attention_id: string;
  readonly occurred_at: number;
  readonly offset_min: number;
  readonly user_id: string;
  readonly parameter_version_id: string | null;
  readonly content_version_id: string | null;
  readonly corrects_event_id: string | null;
  readonly correction_reason: string | null;
  readonly complexity: string;
  readonly birth_date: string | null;
  readonly weight_tenths_kg: number | null;
};

type MeasurementRow = {
  readonly recorded_seq: number;
  readonly event_id: string;
  readonly attention_id: string;
  readonly occurred_at: number;
  readonly offset_min: number;
  readonly user_id: string;
  readonly bleeding_ml: number;
  readonly method: string | null;
  readonly bleeding_time: string;
  readonly abnormal_uterine_tone: number | null;
  readonly systolic: number;
  readonly diastolic: number;
  readonly heart_rate: number;
  readonly temperature_tenths_c: number | null;
  readonly consciousness: string | null;
  readonly skin_color: string | null;
  readonly capillary_refill: string | null;
  readonly hemoglobin_state: string | null;
  readonly hemoglobin_tenths_gdl: number | null;
  readonly collapse_or_coagulopathy: number | null;
  readonly rules_version: string;
};

type ActivationRow = {
  readonly recorded_seq: number;
  readonly event_id: string;
  readonly attention_id: string;
  readonly occurred_at: number;
  readonly offset_min: number;
  readonly user_id: string;
  readonly corrects_event_id: string | null;
  readonly correction_reason: string | null;
  readonly team_defined: number;
  readonly leader: string | null;
};

type AuditRow = {
  readonly recorded_seq: number;
  readonly audit_id: string;
  readonly attention_id: string;
  readonly event_id: string;
  readonly field: string;
  readonly previous_value: string | null;
  readonly new_value: string | null;
  readonly occurred_at: number;
  readonly offset_min: number;
  readonly user_id: string;
};

type StateRow = {
  readonly id: string;
  readonly attention_id: string;
  readonly ord: number;
  readonly state: string;
  readonly occurred_at: number;
  readonly offset_min: number;
  readonly user_id: string;
  readonly reason: string | null;
  readonly continues_attention: number | null;
};

// Topes de lectura: los mismos que admite el servidor por atención.
const MAX_CHAIN_ROWS = 1000;
const MAX_AUDIT_ROWS = 1000;

const START_COLUMNS = `e.recorded_seq, e.event_id, e.attention_id, e.occurred_at, e.offset_min, e.user_id,
              e.parameter_version_id, e.content_version_id, e.corrects_event_id, e.correction_reason,
              s.complexity, s.birth_date, s.weight_tenths_kg`;

const MEASUREMENT_COLUMNS = `e.recorded_seq, e.event_id, e.attention_id, e.occurred_at, e.offset_min,
              e.user_id, m.bleeding_ml, m.method, m.bleeding_time, m.abnormal_uterine_tone,
              m.systolic, m.diastolic, m.heart_rate, m.temperature_tenths_c, m.consciousness,
              m.skin_color, m.capillary_refill, m.hemoglobin_state, m.hemoglobin_tenths_gdl,
              m.collapse_or_coagulopathy, m.rules_version`;

const EVENT_INSERT =
  'INSERT INTO clinical_event (event_id, attention_id, class, occurred_at, offset_min, user_id, parameter_version_id, content_version_id, corrects_event_id, correction_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)';

const ATTENTION_COLUMNS =
  'attention_id, visit_id, user_id, opened_at, opened_offset_min, closed_at, closed_offset_min, visit_state, current_step, local_revision, synced_revision, server_version, conflict_server_version, conflict_summary';

const corrupted = (): Error => createAppError('storage', 'Corrupted attention row');

const toAttention = (row: AttentionRow): Attention => {
  if (!isVisitState(row.visit_state)) {
    throw corrupted();
  }
  const hasConflict = row.conflict_server_version !== null || row.conflict_summary !== null;
  const attention: Attention = {
    attentionId: row.attention_id,
    visitId: row.visit_id,
    userId: row.user_id,
    openedAt: row.opened_at,
    openedOffsetMin: row.opened_offset_min,
    closedAt: row.closed_at,
    closedOffsetMin: row.closed_offset_min,
    visitState: row.visit_state,
    currentStep: row.current_step,
    localRevision: row.local_revision,
    syncedRevision: row.synced_revision,
    serverVersion: row.server_version,
    conflict: hasConflict
      ? { serverVersion: row.conflict_server_version, summary: row.conflict_summary }
      : null,
  };
  // Las restricciones CHECK lo impiden; si llega a pasar, la base está dañada.
  if (!isConsistentAttention(attention)) {
    throw corrupted();
  }
  return attention;
};

const toStartEvent = (row: StartRow): StartEvent => {
  if (!isComplexityLevel(row.complexity)) {
    throw corrupted();
  }
  // Las restricciones CHECK lo impiden; si llega a pasar, la base está dañada.
  const weight = row.weight_tenths_kg;
  if (
    (row.birth_date !== null && parseIsoDate(row.birth_date) === null) ||
    (weight !== null &&
      (!Number.isInteger(weight) || weight < 1 || weight > WEIGHT_HARD_MAX_TENTHS))
  ) {
    throw corrupted();
  }
  const eventClass: ClinicalEventClass = 'HPP_INICIO';
  return {
    eventId: row.event_id,
    attentionId: row.attention_id,
    class: eventClass,
    occurredAt: row.occurred_at,
    offsetMin: row.offset_min,
    userId: row.user_id,
    parameterVersionId: row.parameter_version_id,
    contentVersionId: row.content_version_id,
    correctsEventId: row.corrects_event_id,
    correctionReason: row.correction_reason,
    recordedSeq: row.recorded_seq,
    complexity: row.complexity,
    birthDate: row.birth_date,
    weightTenthsKg: weight,
  };
};

// 0/1 de la base a booleano; cualquier otro número es una fila dañada.
const toBoolean = (value: number | null): boolean | null => {
  if (value === null) {
    return null;
  }
  if (value !== 0 && value !== 1) {
    throw corrupted();
  }
  return value === 1;
};

// Una opción vacía es válida; una con un texto que no es de la lista es una fila dañada.
const toOption = <T extends string>(
  value: string | null,
  isOption: (candidate: unknown) => candidate is T,
): T | null => {
  if (value === null) {
    return null;
  }
  if (!isOption(value)) {
    throw corrupted();
  }
  return value;
};

const toMeasurementEvent = (row: MeasurementRow): MeasurementEvent => {
  // Las restricciones CHECK lo impiden; si llega a pasar, la base está dañada.
  if (!isBleedingTime(row.bleeding_time)) {
    throw corrupted();
  }
  const eventClass: ClinicalEventClass = 'HPP_MEDICION';
  return {
    eventId: row.event_id,
    attentionId: row.attention_id,
    class: eventClass,
    occurredAt: row.occurred_at,
    offsetMin: row.offset_min,
    userId: row.user_id,
    parameterVersionId: null,
    contentVersionId: null,
    correctsEventId: null,
    correctionReason: null,
    recordedSeq: row.recorded_seq,
    bleedingMl: row.bleeding_ml,
    method: toOption(row.method, isBleedingMethod),
    bleedingTime: row.bleeding_time,
    abnormalUterineTone: toBoolean(row.abnormal_uterine_tone),
    systolic: row.systolic,
    diastolic: row.diastolic,
    heartRate: row.heart_rate,
    temperatureTenthsC: row.temperature_tenths_c,
    consciousness: toOption(row.consciousness, isConsciousness),
    skinColor: toOption(row.skin_color, isSkinColor),
    capillaryRefill: toOption(row.capillary_refill, isCapillaryRefill),
    hemoglobinState: toOption(row.hemoglobin_state, isHemoglobinState),
    hemoglobinTenthsGdl: row.hemoglobin_tenths_gdl,
    collapseOrCoagulopathy: toBoolean(row.collapse_or_coagulopathy),
    rulesVersion: row.rules_version,
  };
};

const toActivationEvent = (row: ActivationRow): ActivationEvent => {
  // Las restricciones CHECK y el dominio lo impiden; si llega a pasar, la base está dañada.
  if (row.leader !== null && !isValidLeader(row.leader)) {
    throw corrupted();
  }
  const teamDefined = toBoolean(row.team_defined);
  if (teamDefined === null) {
    throw corrupted();
  }
  const eventClass: ClinicalEventClass = 'HPP_ACTIVACION';
  return {
    eventId: row.event_id,
    attentionId: row.attention_id,
    class: eventClass,
    occurredAt: row.occurred_at,
    offsetMin: row.offset_min,
    userId: row.user_id,
    parameterVersionId: null,
    contentVersionId: null,
    correctsEventId: row.corrects_event_id,
    correctionReason: row.correction_reason,
    recordedSeq: row.recorded_seq,
    teamDefined,
    leader: row.leader,
  };
};

type ContactRow = {
  readonly recorded_seq: number;
  readonly event_id: string;
  readonly attention_id: string;
  readonly occurred_at: number;
  readonly offset_min: number;
  readonly user_id: string;
  readonly reason: string;
};

const toContactEvent = (row: ContactRow): ContactEvent => {
  // El CHECK de la base lo impide; si llega a pasar, la base está dañada.
  if (!isContactReason(row.reason)) {
    throw corrupted();
  }
  return {
    eventId: row.event_id,
    attentionId: row.attention_id,
    occurredAt: row.occurred_at,
    offsetMin: row.offset_min,
    userId: row.user_id,
    reason: row.reason,
    recordedSeq: row.recorded_seq,
  };
};

type TreatmentRow = {
  readonly recorded_seq: number;
  readonly event_id: string;
  readonly attention_id: string;
  readonly occurred_at: number;
  readonly offset_min: number;
  readonly user_id: string;
  readonly item: string;
  readonly route: string | null;
  readonly ordinal: number | null;
  readonly causes: string | null;
  readonly corrects_event_id: string | null;
};

// Las causas 4T guardadas («TONE,THROMBIN»; vacío si se desmarcaron todas) en el orden del catálogo.
const causesOf = (value: string | null): TreatmentEvent['causes'] => {
  if (value === null) {
    return null;
  }
  const names = value === '' ? [] : value.split(',');
  if (!names.every(isCause4T)) {
    throw corrupted();
  }
  return sortedCauses(names as Cause4T[]);
};

const toTreatmentEvent = (row: TreatmentRow): TreatmentEvent => {
  // Los CHECK de la base lo impiden; si llega a pasar, la base está dañada.
  if (!isTreatmentItem(row.item) || (row.route !== null && !isMisoprostolRoute(row.route))) {
    throw corrupted();
  }
  return {
    eventId: row.event_id,
    attentionId: row.attention_id,
    occurredAt: row.occurred_at,
    offsetMin: row.offset_min,
    userId: row.user_id,
    item: row.item,
    route: row.route as TreatmentEvent['route'],
    ordinal: row.ordinal,
    causes: causesOf(row.causes),
    correctsEventId: row.corrects_event_id,
    recordedSeq: row.recorded_seq,
  };
};

const toAuditEntry = (row: AuditRow): AuditEntry => {
  if (!isAuditedField(row.field)) {
    throw corrupted();
  }
  return {
    auditId: row.audit_id,
    attentionId: row.attention_id,
    eventId: row.event_id,
    field: row.field,
    previousValue: row.previous_value,
    newValue: row.new_value,
    occurredAt: row.occurred_at,
    offsetMin: row.offset_min,
    userId: row.user_id,
    recordedSeq: row.recorded_seq,
  };
};

const toStateChange = (row: StateRow): VisitStateChange => {
  if (!isVisitState(row.state)) {
    throw corrupted();
  }
  return {
    id: row.id,
    attentionId: row.attention_id,
    ord: row.ord,
    state: row.state,
    occurredAt: row.occurred_at,
    offsetMin: row.offset_min,
    userId: row.user_id,
    reason: row.reason,
    continuesAttention: row.continues_attention === null ? null : row.continues_attention === 1,
  };
};

const insertEventRow = async (tx: Tx, event: ClinicalEvent): Promise<void> => {
  await tx.exec(EVENT_INSERT, [
    event.eventId,
    event.attentionId,
    event.class,
    event.occurredAt,
    event.offsetMin,
    event.userId,
    event.parameterVersionId,
    event.contentVersionId,
    event.correctsEventId,
    event.correctionReason,
  ]);
};

const insertStateChange = async (tx: Tx, change: VisitStateChange): Promise<void> => {
  await tx.exec(
    'INSERT INTO visit_state_change (id, attention_id, ord, state, occurred_at, offset_min, user_id, reason, continues_attention) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      change.id,
      change.attentionId,
      change.ord,
      change.state,
      change.occurredAt,
      change.offsetMin,
      change.userId,
      change.reason,
      change.continuesAttention === null ? null : Number(change.continuesAttention),
    ],
  );
};

// Control optimista: la lectura y la escritura ocurren en la misma transacción, así que si la
// revisión sigue siendo la leída nadie más escribió en medio.
const bumpRevision = async (
  tx: Tx,
  attentionId: string,
  expectedRevision: number,
  nextStep: string | null,
): Promise<void> => {
  const current = await tx.first<{ readonly local_revision: number }>(
    'SELECT local_revision FROM attention WHERE attention_id = ?',
    [attentionId],
  );
  if (current === null || current.local_revision !== expectedRevision) {
    throw createAppError('storage', 'The attention changed while saving');
  }
  await tx.exec(
    'UPDATE attention SET local_revision = ?, current_step = ? WHERE attention_id = ? AND local_revision = ?',
    [expectedRevision + 1, nextStep, attentionId, expectedRevision],
  );
};

const insertAudits = async (tx: Tx, audits: readonly AuditEntry[]): Promise<void> => {
  for (const audit of audits) {
    await tx.exec(
      'INSERT INTO audit_entry (audit_id, attention_id, event_id, field, previous_value, new_value, occurred_at, offset_min, user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [
        audit.auditId,
        audit.attentionId,
        audit.eventId,
        audit.field,
        audit.previousValue,
        audit.newValue,
        audit.occurredAt,
        audit.offsetMin,
        audit.userId,
      ],
    );
  }
};

export const createSqliteAttentionRepository = (): AttentionRepository => ({
  insertNew: async (tx, { attention, stateChange, startEvent }) => {
    if (!isConsistentAttention(attention)) {
      throw createAppError('invalid-input', 'The attention is not valid');
    }
    await tx.exec(
      `INSERT INTO attention (${ATTENTION_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        attention.attentionId,
        attention.visitId,
        attention.userId,
        attention.openedAt,
        attention.openedOffsetMin,
        attention.closedAt,
        attention.closedOffsetMin,
        attention.visitState,
        attention.currentStep,
        attention.localRevision,
        attention.syncedRevision,
        attention.serverVersion,
        attention.conflict?.serverVersion ?? null,
        attention.conflict?.summary ?? null,
      ],
    );
    await insertStateChange(tx, stateChange);
    await insertEventRow(tx, startEvent);
    await tx.exec(
      'INSERT INTO event_start (event_id, complexity, birth_date, weight_tenths_kg) VALUES (?, ?, ?, ?)',
      [startEvent.eventId, startEvent.complexity, startEvent.birthDate, startEvent.weightTenthsKg],
    );
  },
  find: async (reader: Reader, attentionId) => {
    const row = await reader.first<AttentionRow>(
      `SELECT ${ATTENTION_COLUMNS} FROM attention WHERE attention_id = ?`,
      [attentionId],
    );
    return row ? toAttention(row) : null;
  },
  listOpen: async (reader: Reader, userId, limit) =>
    (
      await reader.query<AttentionRow>(
        `SELECT ${ATTENTION_COLUMNS} FROM attention WHERE user_id = ? AND visit_state <> 'CLOSED' ORDER BY opened_at DESC, attention_id LIMIT ?`,
        [userId, limit],
      )
    ).map(toAttention),
  startEventOf: async (reader: Reader, attentionId) => {
    const row = await reader.first<StartRow>(
      `SELECT ${START_COLUMNS}
         FROM clinical_event e JOIN event_start s ON s.event_id = e.event_id
        WHERE e.attention_id = ? AND e.class = 'HPP_INICIO' AND e.corrects_event_id IS NULL`,
      [attentionId],
    );
    return row ? toStartEvent(row) : null;
  },
  stateChangesOf: async (reader: Reader, attentionId) =>
    (
      await reader.query<StateRow>(
        'SELECT id, attention_id, ord, state, occurred_at, offset_min, user_id, reason, continues_attention FROM visit_state_change WHERE attention_id = ? ORDER BY ord LIMIT 200',
        [attentionId],
      )
    ).map(toStateChange),
  startChainOf: async (reader: Reader, attentionId) =>
    (
      await reader.query<StartRow>(
        `SELECT ${START_COLUMNS}
           FROM clinical_event e JOIN event_start s ON s.event_id = e.event_id
          WHERE e.attention_id = ? AND e.class = 'HPP_INICIO'
          ORDER BY e.recorded_seq LIMIT ?`,
        [attentionId, MAX_CHAIN_ROWS],
      )
    ).map(toStartEvent),
  auditEntriesOf: async (reader: Reader, attentionId) =>
    (
      await reader.query<AuditRow>(
        `SELECT recorded_seq, audit_id, attention_id, event_id, field, previous_value, new_value,
                occurred_at, offset_min, user_id
           FROM audit_entry WHERE attention_id = ? ORDER BY recorded_seq LIMIT ?`,
        [attentionId, MAX_AUDIT_ROWS],
      )
    ).map(toAuditEntry),
  appendPatientData: async (
    tx,
    { attentionId, expectedRevision, nextStep, correction, audits },
  ) => {
    await bumpRevision(tx, attentionId, expectedRevision, nextStep);
    await insertEventRow(tx, correction);
    await tx.exec(
      'INSERT INTO event_start (event_id, complexity, birth_date, weight_tenths_kg) VALUES (?, ?, ?, ?)',
      [correction.eventId, correction.complexity, correction.birthDate, correction.weightTenthsKg],
    );
    await insertAudits(tx, audits);
  },
  measurementsOf: async (reader: Reader, attentionId) => {
    // Un límite más que el tope: si la base tuviera más, está dañada y no se devuelven a medias.
    const rows = await reader.query<MeasurementRow>(
      `SELECT ${MEASUREMENT_COLUMNS}
         FROM clinical_event e JOIN event_measurement m ON m.event_id = e.event_id
        WHERE e.attention_id = ? AND e.class = 'HPP_MEDICION'
        ORDER BY e.recorded_seq LIMIT ?`,
      [attentionId, MAX_MEASUREMENTS + 1],
    );
    if (rows.length > MAX_MEASUREMENTS) {
      throw corrupted();
    }
    return rows.map(toMeasurementEvent);
  },
  activationChainOf: async (reader: Reader, attentionId) => {
    // Un límite más que el tope: si la base tuviera más, está dañada y no se devuelven a medias.
    const rows = await reader.query<ActivationRow>(
      `SELECT e.recorded_seq, e.event_id, e.attention_id, e.occurred_at, e.offset_min, e.user_id,
              e.corrects_event_id, e.correction_reason, a.team_defined, a.leader
         FROM clinical_event e JOIN event_activation a ON a.event_id = e.event_id
        WHERE e.attention_id = ? AND e.class = 'HPP_ACTIVACION'
        ORDER BY e.recorded_seq LIMIT ?`,
      [attentionId, MAX_ACTIVATION_EVENTS + 1],
    );
    if (rows.length > MAX_ACTIVATION_EVENTS) {
      throw corrupted();
    }
    return rows.map(toActivationEvent);
  },
  appendActivation: async (tx, { attentionId, expectedRevision, nextStep, event, audits }) => {
    if (event.attentionId !== attentionId) {
      throw createAppError('invalid-input', 'The activation belongs to another attention');
    }
    await bumpRevision(tx, attentionId, expectedRevision, nextStep);
    await insertEventRow(tx, event);
    await tx.exec(
      'INSERT INTO event_activation (event_id, team_defined, leader) VALUES (?, ?, ?)',
      [event.eventId, Number(event.teamDefined), event.leader],
    );
    await insertAudits(tx, audits);
  },
  contactsOf: async (reader: Reader, attentionId) => {
    // Un límite más que el tope: si la base tuviera más, está dañada y no se devuelven a medias.
    const rows = await reader.query<ContactRow>(
      `SELECT recorded_seq, event_id, attention_id, occurred_at, offset_min, user_id, reason
         FROM contact_event
        WHERE attention_id = ?
        ORDER BY recorded_seq LIMIT ?`,
      [attentionId, MAX_CONTACT_EVENTS + 1],
    );
    if (rows.length > MAX_CONTACT_EVENTS) {
      throw corrupted();
    }
    return rows.map(toContactEvent);
  },
  appendContact: async (tx, { attentionId, expectedRevision, nextStep, event }) => {
    if (event.attentionId !== attentionId) {
      throw createAppError('invalid-input', 'The contact belongs to another attention');
    }
    await bumpRevision(tx, attentionId, expectedRevision, nextStep);
    await tx.exec(
      `INSERT INTO contact_event (event_id, attention_id, occurred_at, offset_min, user_id, reason)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        event.eventId,
        event.attentionId,
        event.occurredAt,
        event.offsetMin,
        event.userId,
        event.reason,
      ],
    );
  },
  treatmentsOf: async (reader: Reader, attentionId) => {
    // Un límite más que el tope: si la base tuviera más, está dañada y no se devuelven a medias.
    const rows = await reader.query<TreatmentRow>(
      `SELECT recorded_seq, event_id, attention_id, occurred_at, offset_min, user_id, item, route,
              ordinal, causes, corrects_event_id
         FROM treatment_event
        WHERE attention_id = ?
        ORDER BY recorded_seq LIMIT ?`,
      [attentionId, MAX_TREATMENT_EVENTS + 1],
    );
    if (rows.length > MAX_TREATMENT_EVENTS) {
      throw corrupted();
    }
    return rows.map(toTreatmentEvent);
  },
  appendTreatment: async (tx, { attentionId, expectedRevision, nextStep, events }) => {
    if (events.length === 0 || events.some((event) => event.attentionId !== attentionId)) {
      throw createAppError('invalid-input', 'The treatment events are not those of this attention');
    }
    await bumpRevision(tx, attentionId, expectedRevision, nextStep);
    for (const event of events) {
      await tx.exec(
        `INSERT INTO treatment_event
           (event_id, attention_id, occurred_at, offset_min, user_id, item, route, ordinal, causes,
            corrects_event_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          event.eventId,
          event.attentionId,
          event.occurredAt,
          event.offsetMin,
          event.userId,
          event.item,
          event.route,
          event.ordinal,
          event.causes === null ? null : event.causes.join(','),
          event.correctsEventId,
        ],
      );
    }
  },
  appendClosure: async (tx, { attentionId, expectedRevision, closed, stateChange }) => {
    if (
      closed.attentionId !== attentionId ||
      stateChange.attentionId !== attentionId ||
      stateChange.state !== 'CLOSED' ||
      closed.visitState !== 'CLOSED' ||
      closed.localRevision !== expectedRevision + 1 ||
      !isConsistentAttention(closed) ||
      // El servidor no admite un cierre anterior a la apertura y la base no lo comprueba.
      (closed.closedAt ?? 0) < closed.openedAt
    ) {
      throw createAppError('invalid-input', 'The closure is not valid');
    }
    const current = await tx.first<{
      readonly local_revision: number;
      readonly visit_state: string;
    }>('SELECT local_revision, visit_state FROM attention WHERE attention_id = ?', [attentionId]);
    if (
      current === null ||
      current.local_revision !== expectedRevision ||
      current.visit_state === 'CLOSED'
    ) {
      throw createAppError('storage', 'The attention changed while saving');
    }
    await tx.exec(
      `UPDATE attention
         SET local_revision = ?, current_step = ?, visit_state = 'CLOSED', closed_at = ?, closed_offset_min = ?
       WHERE attention_id = ? AND local_revision = ?`,
      [
        closed.localRevision,
        closed.currentStep,
        closed.closedAt,
        closed.closedOffsetMin,
        attentionId,
        expectedRevision,
      ],
    );
    await insertStateChange(tx, stateChange);
  },
  appendMeasurement: async (tx, { attentionId, expectedRevision, nextStep, measurement }) => {
    if (measurement.attentionId !== attentionId) {
      throw createAppError('invalid-input', 'The measurement belongs to another attention');
    }
    await bumpRevision(tx, attentionId, expectedRevision, nextStep);
    await insertEventRow(tx, measurement);
    await tx.exec(
      `INSERT INTO event_measurement (
         event_id, bleeding_ml, method, bleeding_time, abnormal_uterine_tone, systolic, diastolic,
         heart_rate, temperature_tenths_c, consciousness, skin_color, capillary_refill,
         hemoglobin_state, hemoglobin_tenths_gdl, collapse_or_coagulopathy, rules_version
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        measurement.eventId,
        measurement.bleedingMl,
        measurement.method,
        measurement.bleedingTime,
        measurement.abnormalUterineTone === null ? null : Number(measurement.abnormalUterineTone),
        measurement.systolic,
        measurement.diastolic,
        measurement.heartRate,
        measurement.temperatureTenthsC,
        measurement.consciousness,
        measurement.skinColor,
        measurement.capillaryRefill,
        measurement.hemoglobinState,
        measurement.hemoglobinTenthsGdl,
        measurement.collapseOrCoagulopathy === null
          ? null
          : Number(measurement.collapseOrCoagulopathy),
        measurement.rulesVersion,
      ],
    );
  },
});
