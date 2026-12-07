/**
 * Activation of the team (HU-11, P-07): who leads the team and whether the team already stands in
 * its positions. Both are saved as `HPP_ACTIVACION` events that correct each other (a linear chain
 * like the start events); the head holds the current values. The leader is an optional free text
 * (V-36 supuesto: one line of at most 40 characters, no patient data), and every change of it is
 * audited (E-07, field `LEADER`).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ActivationEvent } from './clinical-event';
import { headOfLinearChain } from './event-chain';

// Largo máximo del líder: el de los valores de la auditoría (`MAX_AUDIT_VALUE_LENGTH`) y el del servidor.
export const MAX_LEADER_LENGTH = 40;

// Cada guardado agrega a lo más un evento; el servidor admite 100 por atención (`MAXIMO_ACTIVACIONES`).
export const MAX_ACTIVATION_EVENTS = 100;

// Empieza con letra o dígito y solo lleva letras, dígitos, espacios y `. , ' ( ) / -`: sin saltos de
// línea, signos de marcado ni caracteres de control. Es la misma regla del servidor.
const LEADER_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} .,'()/-]*$/u;

export type LeaderError = 'LEADER_TOO_LONG' | 'LEADER_INVALID';

export type LeaderReading =
  | { readonly ok: true; readonly leader: string | null }
  | { readonly ok: false; readonly error: LeaderError };

// Lo que se digitó → el texto que se guarda: sin espacios en los extremos ni repetidos; vacío es «sin líder».
export const readLeader = (typed: string): LeaderReading => {
  const text = typed.trim().replace(/ {2,}/g, ' ');
  if (text === '') {
    return { ok: true, leader: null };
  }
  if (text.length > MAX_LEADER_LENGTH) {
    return { ok: false, error: 'LEADER_TOO_LONG' };
  }
  if (!LEADER_PATTERN.test(text)) {
    return { ok: false, error: 'LEADER_INVALID' };
  }
  return { ok: true, leader: text };
};

// Verdadero si el texto ya está en la forma que se guarda (lo que lee la base y la repetición).
export const isValidLeader = (value: string): boolean => {
  const reading = readLeader(value);
  return reading.ok && reading.leader === value;
};

// Valor vigente de la activación.
export type Activation = {
  readonly teamDefined: boolean;
  readonly leader: string | null;
};

export const EMPTY_ACTIVATION: Activation = { teamDefined: false, leader: null };

// Cabeza de la cadena de activación: null si está vacía o no es lineal.
export const headOfActivationChain = (chain: readonly ActivationEvent[]): ActivationEvent | null =>
  headOfLinearChain(chain);

// Valor vigente: el de la cabeza; sin eventos todavía el equipo no está definido ni hay líder.
export const activationOf = (head: ActivationEvent | null): Activation =>
  head === null ? EMPTY_ACTIVATION : { teamDefined: head.teamDefined, leader: head.leader };

export type ActivationChange = {
  readonly teamDefined: boolean;
  readonly leader: string | null;
};

// Qué cambia al guardar `next` sobre el valor vigente `current`. Sin cambios no se guarda nada (D11-04).
// El equipo definido no se deshace (D11-05): un `teamDefined` falso sobre uno verdadero se ignora.
export const changeBetween = (
  current: Activation,
  next: { readonly teamDefined: boolean; readonly leader: string | null },
): ActivationChange | null => {
  const teamDefined = current.teamDefined || next.teamDefined;
  const changes = teamDefined !== current.teamDefined || next.leader !== current.leader;
  return changes ? { teamDefined, leader: next.leader } : null;
};
