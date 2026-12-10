/**
 * The chain of start events of an attention: the original event of HU-01 and, after it, one
 * correction per save of the basic data of the patient (HU-02). The chain is linear: every event
 * is corrected at most once, so there is exactly one head, and the head holds the current data.
 * Events are never edited; a change is a new event that corrects the previous head (I-A2).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { PatientData } from './audit-entry';
import type { StartEvent } from './clinical-event';

// Cada guardado agrega a lo más una corrección y el servidor admite 1000 eventos y 1000 registros
// de auditoría (dos por corrección como máximo): con 400 correcciones quedan lejos de ambos topes.
export const MAX_START_EVENTS = 400;

// Cabeza de la cadena: el evento que ningún otro corrige. Null si la cadena está vacía o no es
// lineal (dos originales, una bifurcación, un evento que corrige a uno ajeno o un ciclo).
export const headOfStartChain = (chain: readonly StartEvent[]): StartEvent | null => {
  if (chain.length === 0) {
    return null;
  }
  const ids = new Set(chain.map((event) => event.eventId));
  const originals = chain.filter((event) => event.correctsEventId === null);
  const corrected = chain
    .map((event) => event.correctsEventId)
    .filter((id): id is string => id !== null);
  const heads = chain.filter((event) => !corrected.includes(event.eventId));
  const head = heads[0];
  const isLinear =
    ids.size === chain.length &&
    originals.length === 1 &&
    new Set(corrected).size === corrected.length &&
    corrected.every((id) => ids.has(id)) &&
    heads.length === 1 &&
    head !== undefined;
  if (!isLinear) {
    return null;
  }
  // Recorrer desde la cabeza hasta el original debe pasar por todos: descarta ciclos aislados.
  const byId = new Map(chain.map((event) => [event.eventId, event] as const));
  let visited = 0;
  let cursor: StartEvent | undefined = head;
  while (cursor !== undefined && visited <= chain.length) {
    visited += 1;
    cursor = cursor.correctsEventId === null ? undefined : byId.get(cursor.correctsEventId);
  }
  return visited === chain.length ? head : null;
};

// Datos vigentes: los de la cabeza (vacíos mientras solo exista el evento original).
export const patientDataOf = (head: StartEvent): PatientData => ({
  birthDate: head.birthDate,
  weightTenthsKg: head.weightTenthsKg,
});
