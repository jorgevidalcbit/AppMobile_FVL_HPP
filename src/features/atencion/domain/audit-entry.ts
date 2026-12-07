/**
 * Audit of the changes of critical data (E-07): who changed which field, from which value to
 * which, and when. The list of audited fields lives in this single module so each next unit adds
 * its own (procedure, response of the bleeding control, closing); HU-11 adds the leader. An entry is immutable and
 * is saved in the same transaction as the change it records.
 *
 * Replaying the entries of a field in order, starting from an empty value, gives the current value
 * (CA-E07.7): each entry starts from the value the previous one left.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import { formatWeight } from './patient-data';

// Datos críticos de esta unidad (D2-03): por confirmar con la Fundación.
// El líder del equipo (HU-11) cambia con la activación, no con los datos de la paciente (D11-06).
export const AUDITED_FIELDS = ['BIRTH_DATE', 'WEIGHT_KG', 'LEADER'] as const;

export type AuditedField = (typeof AUDITED_FIELDS)[number];

export const MAX_AUDIT_VALUE_LENGTH = 40;

export const isAuditedField = (value: unknown): value is AuditedField =>
  AUDITED_FIELDS.some((field) => field === value);

export type AuditEntry = {
  readonly auditId: string;
  readonly attentionId: string;
  // El evento de corrección que lleva el cambio.
  readonly eventId: string;
  readonly field: AuditedField;
  readonly previousValue: string | null;
  readonly newValue: string | null;
  readonly occurredAt: number;
  readonly offsetMin: number;
  readonly userId: string;
  // Orden de inserción local; lo asigna la base al guardar (vacío antes).
  readonly recordedSeq: number | null;
};

// Valor vigente de los datos básicos de la paciente.
export type PatientData = {
  readonly birthDate: string | null;
  readonly weightTenthsKg: number | null;
};

export const EMPTY_PATIENT_DATA: PatientData = { birthDate: null, weightTenthsKg: null };

export type AuditedChange = {
  readonly field: AuditedField;
  readonly previousValue: string | null;
  readonly newValue: string | null;
};

// Valor canónico de cada campo: fecha `YYYY-MM-DD`, peso en kg con un decimal y punto (`65.0`) y el
// texto del líder (vacío mientras la atención no tenga activación).
export const auditedValuesOf = (
  data: PatientData,
  leader: string | null = null,
): Readonly<Record<AuditedField, string | null>> => ({
  BIRTH_DATE: data.birthDate,
  WEIGHT_KG: data.weightTenthsKg === null ? null : formatWeight(data.weightTenthsKg, '.'),
  LEADER: leader,
});

// Campos cuyo valor canónico difiere entre el vigente y el nuevo; vacío si no cambió nada (D2-04).
export const changesBetween = (
  previous: PatientData,
  next: PatientData,
): readonly AuditedChange[] => {
  const before = auditedValuesOf(previous);
  const after = auditedValuesOf(next);
  return AUDITED_FIELDS.filter((field) => before[field] !== after[field]).map((field) => ({
    field,
    previousValue: before[field],
    newValue: after[field],
  }));
};

// Cambio del líder entre el vigente y el nuevo; null si el texto es el mismo (D11-04).
export const leaderChangeBetween = (
  previous: string | null,
  next: string | null,
): AuditedChange | null =>
  previous === next ? null : { field: 'LEADER', previousValue: previous, newValue: next };

// Orden de la repetición: por inserción local y, sin ella, por hora e identificador.
export const compareAuditEntries = (first: AuditEntry, second: AuditEntry): number => {
  if (first.recordedSeq !== null && second.recordedSeq !== null) {
    return first.recordedSeq - second.recordedSeq;
  }
  if (first.occurredAt !== second.occurredAt) {
    return first.occurredAt - second.occurredAt;
  }
  return first.auditId < second.auditId ? -1 : first.auditId > second.auditId ? 1 : 0;
};

// Repite el historial desde vacío. Devuelve null si algún registro no parte del valor que dejó el anterior.
export const replayAudit = (
  entries: readonly AuditEntry[],
): Readonly<Record<AuditedField, string | null>> | null => {
  const values: Record<AuditedField, string | null> = {
    BIRTH_DATE: null,
    WEIGHT_KG: null,
    LEADER: null,
  };
  for (const entry of [...entries].sort(compareAuditEntries)) {
    if (values[entry.field] !== entry.previousValue) {
      return null;
    }
    values[entry.field] = entry.newValue;
  }
  return values;
};
