/**
 * Contact with the Hospital Padrino (HU-13, P-05 / P-07). Each time the user presses «Hecho» on the
 * contact notice the app saves ONE immutable `CONTACTO` event: the moment of the contact (hour and
 * offset of the device) and the reason the notice was shown. Contacts are independent facts, never
 * corrected and never deleted, and more than one can be saved (CA-13.5, V-37 supuesto). The event
 * carries no data of the patient and no phone number (CA-13.10): the app only dials, it sends
 * nothing to the hospital.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { compareEvents } from './clinical-event';

// Cuántos contactos admite una atención; el servidor admite los mismos (`MAXIMO_CONTACTOS`).
export const MAX_CONTACT_EVENTS = 50;

// Por qué se mostraba el aviso cuando se marcó «Hecho»: la HPP confirmada (P-05, MSG-34) o el estadio
// de baja complejidad (P-07, MSG-15 y MSG-16).
export const CONTACT_REASONS = ['HPP_CONFIRMATION', 'STAGE'] as const;

export type ContactReason = (typeof CONTACT_REASONS)[number];

export const isContactReason = (value: unknown): value is ContactReason =>
  typeof value === 'string' && (CONTACT_REASONS as readonly string[]).includes(value);

export type ContactEvent = {
  readonly eventId: string;
  readonly attentionId: string;
  readonly occurredAt: number;
  readonly offsetMin: number;
  readonly userId: string;
  readonly reason: ContactReason;
  // Orden de inserción; nulo mientras el evento no se ha guardado.
  readonly recordedSeq: number | null;
};

export type NewContactEventInput = {
  readonly eventId: string;
  readonly attentionId: string;
  readonly userId: string;
  readonly occurredAt: number;
  readonly offsetMin: number;
  readonly reason: ContactReason;
};

export const newContactEvent = (input: NewContactEventInput): ContactEvent => ({
  eventId: input.eventId,
  attentionId: input.attentionId,
  occurredAt: input.occurredAt,
  offsetMin: input.offsetMin,
  userId: input.userId,
  reason: input.reason,
  recordedSeq: null,
});

// El contacto más reciente (hora y, si empatan, identificador); nulo si no hay ninguno.
export const lastContactOf = (events: readonly ContactEvent[]): ContactEvent | null =>
  events.reduce<ContactEvent | null>(
    (last, event) => (last === null || compareEvents(event, last) > 0 ? event : last),
    null,
  );

// Por qué se muestra el aviso en cada pantalla: P-05 es la HPP confirmada y P-07 el estadio.
export const CONTACT_SCREENS = ['P-05', 'P-07'] as const;

export type ContactScreen = (typeof CONTACT_SCREENS)[number];

export const CONTACT_REASON_OF_SCREEN: Readonly<Record<ContactScreen, ContactReason>> = {
  'P-05': 'HPP_CONFIRMATION',
  'P-07': 'STAGE',
};

// Los contactos que corresponden a un aviso (los de su motivo), en el orden dado.
export const contactsFor = (
  events: readonly ContactEvent[],
  reason: ContactReason,
): readonly ContactEvent[] => events.filter((event) => event.reason === reason);

// Si un contacto ya atendió el aviso, que entonces deja de ser prominente (CA-13.5). Con la HPP
// confirmada basta un contacto de ese motivo. El estadio puede cambiar con cada evaluación nueva: un
// contacto atiende el aviso del estadio solo si se hizo después de la última medición guardada, y una
// medición nueva lo vuelve a pedir (D13-04, supuesto de V-37).
export const contactSettles = (
  events: readonly ContactEvent[],
  reason: ContactReason,
  lastMeasurementAt: number | null,
): boolean => {
  const own = contactsFor(events, reason);
  if (reason === 'HPP_CONFIRMATION' || lastMeasurementAt === null) {
    return own.length > 0;
  }
  return own.some((event) => event.occurredAt >= lastMeasurementAt);
};
