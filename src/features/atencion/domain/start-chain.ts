/**
 * The chain of start events of an attention: the original event of HU-01 and, after it, one
 * correction per save of the basic data of the patient (HU-02). The chain is linear: every event
 * is corrected at most once, so there is exactly one head, and the head holds the current data.
 * Events are never edited; a change is a new event that corrects the previous head (I-A2).
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import type { PatientData } from './audit-entry';
import type { StartEvent } from './clinical-event';
import { headOfLinearChain } from './event-chain';

// Cada guardado agrega a lo más una corrección y el servidor admite 1000 eventos y 1000 registros
// de auditoría (dos por corrección como máximo): con 400 correcciones quedan lejos de ambos topes.
export const MAX_START_EVENTS = 400;

// Cabeza de la cadena de inicio (ver `headOfLinearChain`): null si está vacía o no es lineal.
export const headOfStartChain = (chain: readonly StartEvent[]): StartEvent | null =>
  headOfLinearChain(chain);

// Datos vigentes: los de la cabeza (vacíos mientras solo exista el evento original).
export const patientDataOf = (head: StartEvent): PatientData => ({
  birthDate: head.birthDate,
  weightTenthsKg: head.weightTenthsKg,
});
