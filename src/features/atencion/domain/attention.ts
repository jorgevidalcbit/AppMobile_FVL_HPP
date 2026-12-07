/**
 * Attention aggregate: one HPP episode with one visit. The device generates
 * every identifier, so it can be created and saved without network. There is
 * no field for the patient's name, document or phone (BR-DB-05, CA-01.9).
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import type { VisitState } from './clinical-event';

// Paso de la atención al crearla: la pantalla P-01 (nivel de complejidad).
export const INITIAL_STEP = 'P01';
// Paso al registrar por primera vez los datos de la paciente: la pantalla provisional que hace de P-03.
export const PATIENT_DATA_NEXT_STEP = 'P03';
export const MAX_STEP_LENGTH = 40;

// Al guardar los datos de la paciente por primera vez la atención pasa de P-01/P-02 a P-03; si ya
// iba más adelante (edición desde el resumen) conserva su paso.
export const stepAfterPatientData = (step: string | null): string | null =>
  step === INITIAL_STEP || step === 'P02' ? PATIENT_DATA_NEXT_STEP : step;

export type ServerConflict = {
  // Versión que informó el servidor; no se adopta.
  readonly serverVersion: string | null;
  readonly summary: string | null;
};

export type Attention = {
  readonly attentionId: string;
  readonly visitId: string;
  readonly userId: string;
  readonly openedAt: number;
  readonly openedOffsetMin: number;
  readonly closedAt: number | null;
  readonly closedOffsetMin: number | null;
  readonly visitState: VisitState;
  readonly currentStep: string | null;
  readonly localRevision: number;
  readonly syncedRevision: number;
  // Base64 de 8 bytes: última versión confirmada por un 200 o 201; un 409 no la cambia.
  readonly serverVersion: string | null;
  readonly conflict: ServerConflict | null;
};

export type NewAttentionInput = {
  readonly attentionId: string;
  readonly visitId: string;
  readonly userId: string;
  readonly openedAt: number;
  readonly openedOffsetMin: number;
};

export const newAttention = (input: NewAttentionInput): Attention => ({
  ...input,
  closedAt: null,
  closedOffsetMin: null,
  visitState: 'OPEN',
  currentStep: INITIAL_STEP,
  localRevision: 1,
  syncedRevision: 0,
  serverVersion: null,
  conflict: null,
});

// I-A3: las revisiones son coherentes y la fecha de cierre existe si y solo si está cerrada.
export const isConsistentAttention = (attention: Attention): boolean =>
  Number.isInteger(attention.localRevision) &&
  attention.localRevision >= 1 &&
  Number.isInteger(attention.syncedRevision) &&
  attention.syncedRevision >= 0 &&
  attention.syncedRevision <= attention.localRevision &&
  (attention.visitState === 'CLOSED') === (attention.closedAt !== null) &&
  (attention.closedAt === null) === (attention.closedOffsetMin === null) &&
  (attention.currentStep === null || attention.currentStep.length <= MAX_STEP_LENGTH);

// Las operaciones de la atención son `create` mientras el servidor no la conoce y `update` después.
export const operationFor = (attention: Attention): 'create' | 'update' =>
  attention.syncedRevision === 0 && attention.serverVersion === null ? 'create' : 'update';

export const isOpen = (attention: Attention): boolean => attention.visitState !== 'CLOSED';
