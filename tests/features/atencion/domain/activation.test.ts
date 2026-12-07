/**
 * Tests for the activation of the team (HU-11): the text of the leader (CA-11.4, CA-11.6, V-36), the value
 * that stands, what a save changes, the events that correct each other and the audit of the leader.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  ACTIVATION_REASON_LEADER_CHANGE,
  ACTIVATION_REASON_TEAM_DEFINED,
  activationOf,
  changeBetween,
  EMPTY_ACTIVATION,
  headOfActivationChain,
  isValidLeader,
  leaderChangeBetween,
  MAX_ACTIVATION_EVENTS,
  MAX_LEADER_LENGTH,
  newActivationCorrection,
  newActivationEvent,
  readLeader,
  type ActivationEvent,
} from '../../../../src/features/atencion/domain';

const base = {
  attentionId: 'a1',
  userId: 'user-1',
  occurredAt: 1_000,
  offsetMin: -300,
};

const first = (teamDefined = false, leader: string | null = null): ActivationEvent =>
  newActivationEvent({ ...base, eventId: 'e1', teamDefined, leader });

describe('the text of the leader', () => {
  it('is optional: empty or only spaces means no leader', () => {
    expect(readLeader('')).toEqual({ ok: true, leader: null });
    expect(readLeader('    ')).toEqual({ ok: true, leader: null });
  });

  it('keeps what was typed without the spaces at the ends or the repeated ones', () => {
    expect(readLeader('  Dra.   Perez  ')).toEqual({ ok: true, leader: 'Dra. Perez' });
    expect(readLeader('Dra. Perez (ginecologia)')).toEqual({
      ok: true,
      leader: 'Dra. Perez (ginecologia)',
    });
  });

  it('accepts letters with accents, digits and the few signs of a name or a role', () => {
    for (const text of ["Dr. O'Neil", 'Enf. Ñandú / turno 2', 'Médica 1, UCI', 'Ana-María']) {
      expect(readLeader(text)).toEqual({ ok: true, leader: text });
    }
  });

  it('accepts exactly 40 characters and rejects 41', () => {
    expect(MAX_LEADER_LENGTH).toBe(40);
    expect(readLeader('a'.repeat(40))).toEqual({ ok: true, leader: 'a'.repeat(40) });
    expect(readLeader('a'.repeat(41))).toEqual({ ok: false, error: 'LEADER_TOO_LONG' });
  });

  it('rejects markup, line breaks, control characters and a first character that is not a letter', () => {
    for (const text of [
      '<b>Dra</b>',
      'Dra\nPerez',
      'Dra\tPerez',
      '-Dra',
      '(Dra)',
      'Dra; Perez',
      '@dra',
    ]) {
      expect(readLeader(text)).toEqual({ ok: false, error: 'LEADER_INVALID' });
    }
  });

  it('is valid as stored only when it is already in the form that is saved', () => {
    expect(isValidLeader('Dra. Perez')).toBe(true);
    expect(isValidLeader(' Dra. Perez')).toBe(false);
    expect(isValidLeader('Dra.  Perez')).toBe(false);
    expect(isValidLeader('')).toBe(false);
    expect(isValidLeader('a'.repeat(41))).toBe(false);
  });
});

describe('the value that stands', () => {
  it('is «team not defined, no leader» while there is no event', () => {
    expect(activationOf(null)).toEqual(EMPTY_ACTIVATION);
    expect(EMPTY_ACTIVATION).toEqual({ teamDefined: false, leader: null });
  });

  it('is the one of the head of the chain', () => {
    expect(activationOf(first(true, 'Dra. Perez'))).toEqual({
      teamDefined: true,
      leader: 'Dra. Perez',
    });
  });
});

describe('what a save changes (D11-04, D11-05)', () => {
  const done = { teamDefined: true, leader: 'Dra. Perez' };

  it('changes nothing when the same values are saved again', () => {
    expect(changeBetween(EMPTY_ACTIVATION, { teamDefined: false, leader: null })).toBeNull();
    expect(changeBetween(done, { teamDefined: true, leader: 'Dra. Perez' })).toBeNull();
    expect(changeBetween(done, { teamDefined: false, leader: 'Dra. Perez' })).toBeNull();
  });

  it('changes when only the leader changes, or only «Hecho» is pressed', () => {
    expect(changeBetween(EMPTY_ACTIVATION, { teamDefined: false, leader: 'Dra. Perez' })).toEqual({
      teamDefined: false,
      leader: 'Dra. Perez',
    });
    expect(changeBetween(EMPTY_ACTIVATION, { teamDefined: true, leader: null })).toEqual({
      teamDefined: true,
      leader: null,
    });
  });

  it('never un-defines the team, but lets the leader change or be cleared afterwards', () => {
    expect(changeBetween(done, { teamDefined: false, leader: 'Dr. Gomez' })).toEqual({
      teamDefined: true,
      leader: 'Dr. Gomez',
    });
    expect(changeBetween(done, { teamDefined: false, leader: null })).toEqual({
      teamDefined: true,
      leader: null,
    });
  });
});

describe('the events of the activation', () => {
  it('start with an original event that corrects nothing and carries no versions', () => {
    expect(first(false, 'Dra. Perez')).toMatchObject({
      class: 'HPP_ACTIVACION',
      correctsEventId: null,
      correctionReason: null,
      parameterVersionId: null,
      contentVersionId: null,
      recordedSeq: null,
      teamDefined: false,
      leader: 'Dra. Perez',
    });
  });

  it('are corrected by a new event whose reason says why', () => {
    const original = first(false, 'Dra. Perez');
    const done = newActivationCorrection({
      ...base,
      eventId: 'e2',
      head: original,
      teamDefined: true,
      leader: 'Dra. Perez',
    });
    expect(done).toMatchObject({
      correctsEventId: 'e1',
      correctionReason: ACTIVATION_REASON_TEAM_DEFINED,
      attentionId: 'a1',
    });
    const changed = newActivationCorrection({
      ...base,
      eventId: 'e3',
      head: done,
      teamDefined: true,
      leader: 'Dr. Gomez',
    });
    expect(changed).toMatchObject({
      correctsEventId: 'e2',
      correctionReason: ACTIVATION_REASON_LEADER_CHANGE,
    });
    expect(ACTIVATION_REASON_TEAM_DEFINED).toBe('EQUIPO_DEFINIDO');
    expect(ACTIVATION_REASON_LEADER_CHANGE).toBe('CAMBIO_DE_LIDER');
  });

  it('say the team was defined only on the save that defines it', () => {
    const done = newActivationCorrection({
      ...base,
      eventId: 'e2',
      head: first(true, null),
      teamDefined: true,
      leader: 'Dra. Perez',
    });
    expect(done.correctionReason).toBe(ACTIVATION_REASON_LEADER_CHANGE);
  });

  it('are at most 100 per attention, the same cap as the server', () => {
    expect(MAX_ACTIVATION_EVENTS).toBe(100);
  });
});

describe('the chain of activation events', () => {
  const chain = (): [ActivationEvent, ActivationEvent] => {
    const one = first(false, 'Dra. Perez');
    const two = newActivationCorrection({
      ...base,
      eventId: 'e2',
      head: one,
      teamDefined: true,
      leader: 'Dra. Perez',
    });
    return [one, two];
  };

  it('has no head when it is empty', () => {
    expect(headOfActivationChain([])).toBeNull();
  });

  it('has the last correction as its head, whatever the order it is given in', () => {
    const [one, two] = chain();
    expect(headOfActivationChain([one, two])?.eventId).toBe('e2');
    expect(headOfActivationChain([two, one])?.eventId).toBe('e2');
  });

  it('is not linear with two originals or a fork', () => {
    const [one, two] = chain();
    const otherOriginal: ActivationEvent = { ...first(), eventId: 'e9' };
    expect(headOfActivationChain([one, two, otherOriginal])).toBeNull();
    const fork: ActivationEvent = { ...two, eventId: 'e8' };
    expect(headOfActivationChain([one, two, fork])).toBeNull();
  });
});

describe('the audit of the leader (E-07)', () => {
  it('says nothing when the text is the same', () => {
    expect(leaderChangeBetween(null, null)).toBeNull();
    expect(leaderChangeBetween('Dra. Perez', 'Dra. Perez')).toBeNull();
  });

  it('records the first leader, a change and a clearing from the value that stood', () => {
    expect(leaderChangeBetween(null, 'Dra. Perez')).toEqual({
      field: 'LEADER',
      previousValue: null,
      newValue: 'Dra. Perez',
    });
    expect(leaderChangeBetween('Dra. Perez', 'Dr. Gomez')).toEqual({
      field: 'LEADER',
      previousValue: 'Dra. Perez',
      newValue: 'Dr. Gomez',
    });
    expect(leaderChangeBetween('Dr. Gomez', null)).toEqual({
      field: 'LEADER',
      previousValue: 'Dr. Gomez',
      newValue: null,
    });
  });
});
