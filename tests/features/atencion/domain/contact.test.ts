/**
 * Tests for the contact with the Hospital Padrino in the domain (HU-13): the event, the reason of
 * each screen, which contacts belong to a notice and when a contact settles it (D13-04): the
 * confirmation of the HPP with any contact, the stage only with a contact made after the last
 * measurement.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  CONTACT_REASON_OF_SCREEN,
  CONTACT_REASONS,
  contactSettles,
  contactsFor,
  isContactReason,
  lastContactOf,
  MAX_CONTACT_EVENTS,
  newContactEvent,
  type ContactEvent,
  type ContactReason,
} from '../../../../src/features/atencion/domain';

const contact = (
  eventId: string,
  occurredAt: number,
  reason: ContactReason = 'HPP_CONFIRMATION',
): ContactEvent =>
  newContactEvent({
    eventId,
    attentionId: 'a1',
    userId: 'user-1',
    occurredAt,
    offsetMin: -300,
    reason,
  });

describe('newContactEvent', () => {
  it('has the hour, the offset and the reason, and is not yet saved', () => {
    expect(contact('c1', 1_000, 'STAGE')).toEqual({
      eventId: 'c1',
      attentionId: 'a1',
      occurredAt: 1_000,
      offsetMin: -300,
      userId: 'user-1',
      reason: 'STAGE',
      recordedSeq: null,
    });
  });

  it('carries nothing of the patient and no phone number', () => {
    expect(Object.keys(contact('c1', 1))).toEqual([
      'eventId',
      'attentionId',
      'occurredAt',
      'offsetMin',
      'userId',
      'reason',
      'recordedSeq',
    ]);
  });
});

describe('reasons and screens', () => {
  it('knows the two reasons and the limit of the server', () => {
    expect(CONTACT_REASONS).toEqual(['HPP_CONFIRMATION', 'STAGE']);
    expect(MAX_CONTACT_EVENTS).toBe(50);
    expect(isContactReason('STAGE')).toBe(true);
    expect(isContactReason('stage')).toBe(false);
    expect(isContactReason(null)).toBe(false);
  });

  it('gives each screen its own reason', () => {
    expect(CONTACT_REASON_OF_SCREEN).toEqual({ 'P-05': 'HPP_CONFIRMATION', 'P-07': 'STAGE' });
  });
});

describe('contactsFor and lastContactOf', () => {
  const events = [contact('c1', 100), contact('c2', 300, 'STAGE'), contact('c3', 200)];

  it('keeps only the contacts of a reason, in the given order', () => {
    expect(contactsFor(events, 'HPP_CONFIRMATION').map((event) => event.eventId)).toEqual([
      'c1',
      'c3',
    ]);
    expect(contactsFor([], 'STAGE')).toEqual([]);
  });

  it('gives the latest contact whatever the order, and null with none', () => {
    expect(lastContactOf(events)?.eventId).toBe('c2');
    expect(lastContactOf([])).toBeNull();
  });

  it('breaks a tie by the identifier, the same in any order', () => {
    const tied = [contact('b', 5), contact('a', 5)];
    expect(lastContactOf(tied)?.eventId).toBe('b');
    expect(lastContactOf([...tied].reverse())?.eventId).toBe('b');
  });
});

describe('contactSettles (D13-04)', () => {
  it('settles the confirmation with any contact of that reason, before or after any measurement', () => {
    expect(contactSettles([], 'HPP_CONFIRMATION', 500)).toBe(false);
    expect(contactSettles([contact('c1', 100)], 'HPP_CONFIRMATION', 500)).toBe(true);
    // Un contacto del estadio no atiende el aviso de la confirmación.
    expect(contactSettles([contact('c1', 100, 'STAGE')], 'HPP_CONFIRMATION', 500)).toBe(false);
  });

  it('settles the stage only with a contact made at or after the last measurement', () => {
    expect(contactSettles([contact('c1', 400, 'STAGE')], 'STAGE', 500)).toBe(false);
    expect(contactSettles([contact('c1', 500, 'STAGE')], 'STAGE', 500)).toBe(true);
    expect(contactSettles([contact('c1', 900, 'STAGE')], 'STAGE', 500)).toBe(true);
    expect(contactSettles([contact('c1', 900)], 'STAGE', 500)).toBe(false);
  });

  it('settles the stage with any contact when no measurement is known', () => {
    expect(contactSettles([contact('c1', 1, 'STAGE')], 'STAGE', null)).toBe(true);
    expect(contactSettles([], 'STAGE', null)).toBe(false);
  });
});
