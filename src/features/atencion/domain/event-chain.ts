/**
 * The chain of events of one class that correct each other (start events of HU-01/HU-02,
 * activation events of HU-11). The chain is linear: exactly one original, every event is corrected
 * at most once, so there is exactly one head, and the head holds the current data. Events are
 * never edited; a change is a new event that corrects the previous head (I-A2).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

export type ChainLink = {
  readonly eventId: string;
  readonly correctsEventId: string | null;
};

// Cabeza de la cadena: el evento que ningún otro corrige. Null si la cadena está vacía o no es lineal
// (dos originales, una bifurcación, un evento que corrige a uno ajeno o un ciclo).
export const headOfLinearChain = <T extends ChainLink>(chain: readonly T[]): T | null => {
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
  let cursor: T | undefined = head;
  while (cursor !== undefined && visited <= chain.length) {
    visited += 1;
    cursor = cursor.correctsEventId === null ? undefined : byId.get(cursor.correctsEventId);
  }
  return visited === chain.length ? head : null;
};
