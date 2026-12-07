/**
 * Prepares the pending operation of an attention: its canonical body and the SHA-256 of that body
 * (the fingerprint the server recomputes). The body is the same one the sync handler sends, so what
 * is saved with the attention is what travels later. A new attention prepares a `create`; a later
 * change (HU-02 onwards) prepares the operation of the attention with ALL its records, because every
 * operation carries the whole body.
 *
 * @author Jorge Vidal Orozco
 * @version 1.5.0
 */

import {
  ATTENTION_ENTITY,
  buildAttentionBody,
  fingerprintOf,
  type AttentionSnapshot,
  type TextHasher,
} from '../../offline';
import { operationFor } from '../domain';
import type {
  AttentionChange,
  AttentionRecords,
  ChangePreparer,
  NewAttentionRecords,
  UpdatePreparer,
} from '../application/ports';

export const snapshotOfRecords = ({
  attention,
  stateChanges,
  startEvents,
  auditEntries,
  measurementEvents,
  activationEvents,
  contactEvents,
  treatmentEvents,
}: AttentionRecords): AttentionSnapshot => ({
  attentionId: attention.attentionId,
  visitId: attention.visitId,
  openedAt: attention.openedAt,
  openedOffsetMin: attention.openedOffsetMin,
  closedAt: attention.closedAt,
  closedOffsetMin: attention.closedOffsetMin,
  currentStep: attention.currentStep,
  states: stateChanges.map((stateChange) => ({
    id: stateChange.id,
    ord: stateChange.ord,
    state: stateChange.state,
    occurredAt: stateChange.occurredAt,
    offsetMin: stateChange.offsetMin,
    reason: stateChange.reason,
    continuesAttention: stateChange.continuesAttention,
  })),
  startEvents: startEvents.map((startEvent) => ({
    eventId: startEvent.eventId,
    occurredAt: startEvent.occurredAt,
    offsetMin: startEvent.offsetMin,
    parameterVersionId: startEvent.parameterVersionId,
    contentVersionId: startEvent.contentVersionId,
    correctsEventId: startEvent.correctsEventId,
    correctionReason: startEvent.correctionReason,
    complexity: startEvent.complexity,
    birthDate: startEvent.birthDate,
    weightTenthsKg: startEvent.weightTenthsKg,
  })),
  measurementEvents: measurementEvents.map((event) => ({
    eventId: event.eventId,
    occurredAt: event.occurredAt,
    offsetMin: event.offsetMin,
    parameterVersionId: event.parameterVersionId,
    contentVersionId: event.contentVersionId,
    correctsEventId: event.correctsEventId,
    correctionReason: event.correctionReason,
    bleedingMl: event.bleedingMl,
    method: event.method,
    bleedingTime: event.bleedingTime,
    abnormalUterineTone: event.abnormalUterineTone,
    systolic: event.systolic,
    diastolic: event.diastolic,
    heartRate: event.heartRate,
    temperatureTenthsC: event.temperatureTenthsC,
    consciousness: event.consciousness,
    skinColor: event.skinColor,
    capillaryRefill: event.capillaryRefill,
    hemoglobinState: event.hemoglobinState,
    hemoglobinTenthsGdl: event.hemoglobinTenthsGdl,
    collapseOrCoagulopathy: event.collapseOrCoagulopathy,
    rulesVersion: event.rulesVersion,
  })),
  activationEvents: activationEvents.map((event) => ({
    eventId: event.eventId,
    occurredAt: event.occurredAt,
    offsetMin: event.offsetMin,
    parameterVersionId: event.parameterVersionId,
    contentVersionId: event.contentVersionId,
    correctsEventId: event.correctsEventId,
    correctionReason: event.correctionReason,
    teamDefined: event.teamDefined,
    leader: event.leader,
  })),
  contactEvents: contactEvents.map((event) => ({
    eventId: event.eventId,
    occurredAt: event.occurredAt,
    offsetMin: event.offsetMin,
    reason: event.reason,
  })),
  treatmentEvents: treatmentEvents.map((event) => ({
    eventId: event.eventId,
    occurredAt: event.occurredAt,
    offsetMin: event.offsetMin,
    item: event.item,
    route: event.route,
    ordinal: event.ordinal,
    causes: event.causes,
    correctsEventId: event.correctsEventId,
  })),
  auditEntries: auditEntries.map((entry) => ({
    auditId: entry.auditId,
    eventId: entry.eventId,
    field: entry.field,
    previousValue: entry.previousValue,
    newValue: entry.newValue,
    occurredAt: entry.occurredAt,
    offsetMin: entry.offsetMin,
  })),
});

// Una atención nueva tiene su primer estado, su evento de inicio, ninguna auditoría, medición, activación, contacto ni paso A-B-C.
export const snapshotOf = ({
  attention,
  stateChange,
  startEvent,
}: NewAttentionRecords): AttentionSnapshot =>
  snapshotOfRecords({
    attention,
    stateChanges: [stateChange],
    startEvents: [startEvent],
    auditEntries: [],
    measurementEvents: [],
    activationEvents: [],
    contactEvents: [],
    treatmentEvents: [],
  });

const changeOf = async (
  records: AttentionRecords,
  operation: AttentionChange['operation'],
  hasher: TextHasher,
): Promise<AttentionChange> => {
  const body = buildAttentionBody(snapshotOfRecords(records));
  return {
    entity: ATTENTION_ENTITY,
    attentionId: records.attention.attentionId,
    operation,
    payload: body,
    payloadRevision: records.attention.localRevision,
    fingerprint: await fingerprintOf(body, hasher),
  };
};

export const createChangePreparer =
  (hasher: TextHasher): ChangePreparer =>
  async (records) =>
    changeOf(
      {
        attention: records.attention,
        stateChanges: [records.stateChange],
        startEvents: [records.startEvent],
        auditEntries: [],
        measurementEvents: [],
        activationEvents: [],
        contactEvents: [],
        treatmentEvents: [],
      },
      'create',
      hasher,
    );

// `create` mientras el servidor no conoce la atención y `update` después (regla de la atención).
export const createUpdatePreparer =
  (hasher: TextHasher): UpdatePreparer =>
  async (records) =>
    changeOf(records, operationFor(records.attention), hasher);
