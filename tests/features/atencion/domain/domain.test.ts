/**
 * Tests for the clinical domain: complexity equivalences, attention code
 * examples, the new attention and the event ordering.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  attentionCodeOf,
  compareEvents,
  fromServerComplexity,
  isComplexityLevel,
  isConsistentAttention,
  isOpen,
  isVisitState,
  newAttention,
  newStartEvent,
  operationFor,
  toServerComplexity,
  INITIAL_STEP,
} from '../../../../src/features/atencion/domain';

const ids = {
  attentionId: '123e4567-e89b-42d3-a456-426614174000',
  visitId: '223e4567-e89b-42d3-a456-426614174000',
  userId: 'user-1',
  openedAt: 1_700_000_000_000,
  openedOffsetMin: -300,
};

describe('complexity level', () => {
  it('maps the app values to the server values and back', () => {
    expect(toServerComplexity('LOW')).toBe('BAJA');
    expect(toServerComplexity('MEDIUM_HIGH')).toBe('MEDIANA_ALTA');
    expect(fromServerComplexity('BAJA')).toBe('LOW');
    expect(fromServerComplexity('MEDIANA_ALTA')).toBe('MEDIUM_HIGH');
    expect(fromServerComplexity('ALTA')).toBeNull();
    expect(fromServerComplexity(undefined)).toBeNull();
  });

  it('accepts only the two levels, with no default', () => {
    expect(isComplexityLevel('LOW')).toBe(true);
    expect(isComplexityLevel('MEDIUM_HIGH')).toBe(true);
    expect(isComplexityLevel('HIGH')).toBe(false);
    expect(isComplexityLevel(null)).toBe(false);
    expect(isComplexityLevel('')).toBe(false);
  });
});

describe('attentionCodeOf', () => {
  it('groups the first eight hexadecimal digits in uppercase', () => {
    expect(attentionCodeOf('123e4567-e89b-42d3-a456-426614174000')).toBe('HPP-123E-4567');
    expect(attentionCodeOf('abcdef01-0000-4000-8000-000000000000')).toBe('HPP-ABCD-EF01');
  });

  it('fails for text that is not a uuid', () => {
    expect(() => attentionCodeOf('no-es-uuid')).toThrow('The attention id must be a UUID');
  });
});

describe('newAttention', () => {
  it('opens at step P01 with revision 1, nothing synced and no closing data', () => {
    const attention = newAttention(ids);
    expect(attention).toMatchObject({
      ...ids,
      visitState: 'OPEN',
      currentStep: INITIAL_STEP,
      localRevision: 1,
      syncedRevision: 0,
      serverVersion: null,
      conflict: null,
      closedAt: null,
      closedOffsetMin: null,
    });
    expect(isConsistentAttention(attention)).toBe(true);
    expect(isOpen(attention)).toBe(true);
    expect(operationFor(attention)).toBe('create');
  });

  it('has no field for the identity of the patient', () => {
    expect(Object.keys(newAttention(ids)).join(' ')).not.toMatch(
      /name|nombre|document|phone|telefono|paciente|patient/i,
    );
  });

  it('turns into update once the server knows it', () => {
    const synced = { ...newAttention(ids), syncedRevision: 1, serverVersion: 'AAAAAAAAAAE=' };
    expect(operationFor(synced)).toBe('update');
  });

  it.each([
    ['synced above local', { syncedRevision: 2 }],
    ['revision zero', { localRevision: 0 }],
    ['closed without a closing time', { visitState: 'CLOSED' as const }],
    ['a closing time while open', { closedAt: 5, closedOffsetMin: 0 }],
    ['a closing time without offset', { visitState: 'CLOSED' as const, closedAt: 5 }],
    ['a step that is too long', { currentStep: 'P'.repeat(41) }],
  ])('flags an inconsistent attention: %s', (_label, change) => {
    expect(isConsistentAttention({ ...newAttention(ids), ...change })).toBe(false);
  });

  it('accepts a closed attention with its closing time', () => {
    const closed = {
      ...newAttention(ids),
      visitState: 'CLOSED' as const,
      closedAt: 9,
      closedOffsetMin: -300,
    };
    expect(isConsistentAttention(closed)).toBe(true);
    expect(isOpen(closed)).toBe(false);
  });
});

describe('events', () => {
  it('creates an uncorrected start event with the chosen complexity', () => {
    expect(
      newStartEvent({
        eventId: 'e1',
        attentionId: ids.attentionId,
        userId: 'user-1',
        occurredAt: 5,
        offsetMin: -300,
        complexity: 'MEDIUM_HIGH',
      }),
    ).toEqual({
      // Los datos de la paciente (HU-02) no existen en el evento original: los trae una corrección.
      birthDate: null,
      weightTenthsKg: null,
      eventId: 'e1',
      attentionId: ids.attentionId,
      class: 'HPP_INICIO',
      occurredAt: 5,
      offsetMin: -300,
      userId: 'user-1',
      parameterVersionId: null,
      contentVersionId: null,
      correctsEventId: null,
      correctionReason: null,
      recordedSeq: null,
      complexity: 'MEDIUM_HIGH',
    });
  });

  it('orders by time and breaks ties by identifier', () => {
    const events = [
      { occurredAt: 2, eventId: 'b' },
      { occurredAt: 1, eventId: 'z' },
      { occurredAt: 2, eventId: 'a' },
    ];
    expect([...events].sort(compareEvents).map((event) => event.eventId)).toEqual(['z', 'a', 'b']);
    expect(compareEvents(events[0]!, events[0]!)).toBe(0);
  });

  it('recognizes the visit states', () => {
    expect(['OPEN', 'PAUSED', 'RESUMED', 'CLOSED'].every(isVisitState)).toBe(true);
    expect(isVisitState('ABIERTA')).toBe(false);
  });
});
