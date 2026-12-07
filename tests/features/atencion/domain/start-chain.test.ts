/**
 * Tests for the chain of start events: the correction that carries the patient data, the reason that
 * the system gives it, and how the head of the chain is found (HU-02, I-A2).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import {
  headOfStartChain,
  MAX_START_EVENTS,
  newStartCorrection,
  newStartEvent,
  patientDataOf,
  START_REASON_DATA_CHANGE,
  START_REASON_INITIAL_DATA,
  type StartEvent,
} from '../../../../src/features/atencion/domain';

const id = (kind: string, n: number): string =>
  `${kind}${n.toString(16).padStart(7, '0')}-0000-4000-8000-000000000000`;

const original = (): StartEvent =>
  newStartEvent({
    eventId: id('e', 0),
    attentionId: 'att-1',
    userId: 'user-1',
    occurredAt: 1_000,
    offsetMin: -300,
    complexity: 'MEDIUM_HIGH',
  });

const correct = (
  head: StartEvent,
  n: number,
  birthDate: string | null,
  weightTenthsKg: number | null,
): StartEvent =>
  newStartCorrection({
    eventId: id('e', n),
    head,
    userId: 'user-1',
    occurredAt: 1_000 + n,
    offsetMin: -300,
    birthDate,
    weightTenthsKg,
  });

const chainOf = (saves: number): StartEvent[] => {
  const chain = [original()];
  for (let n = 1; n <= saves; n += 1) {
    chain.push(correct(chain[n - 1]!, n, `19${(70 + n).toString()}-01-01`, 600 + n));
  }
  return chain;
};

describe('newStartEvent', () => {
  it('has no patient data: the original start only carries the level', () => {
    expect(original()).toMatchObject({
      class: 'HPP_INICIO',
      correctsEventId: null,
      correctionReason: null,
      complexity: 'MEDIUM_HIGH',
      birthDate: null,
      weightTenthsKg: null,
    });
  });
});

describe('newStartCorrection', () => {
  it('corrects the original with the reason DATOS_INICIALES and copies the level', () => {
    const head = original();
    const correction = correct(head, 1, '1994-03-07', 655);
    expect(correction).toMatchObject({
      class: 'HPP_INICIO',
      attentionId: 'att-1',
      correctsEventId: head.eventId,
      correctionReason: START_REASON_INITIAL_DATA,
      complexity: 'MEDIUM_HIGH',
      birthDate: '1994-03-07',
      weightTenthsKg: 655,
      recordedSeq: null,
    });
    expect(START_REASON_INITIAL_DATA).toBe('DATOS_INICIALES');
  });

  it('uses CAMBIO_DE_DATOS for every later correction', () => {
    const [first, second] = chainOf(2).slice(1) as [StartEvent, StartEvent];
    expect(first.correctionReason).toBe(START_REASON_INITIAL_DATA);
    expect(second.correctionReason).toBe(START_REASON_DATA_CHANGE);
    expect(second.correctsEventId).toBe(first.eventId);
    expect(START_REASON_DATA_CHANGE).toBe('CAMBIO_DE_DATOS');
  });

  it('keeps the level of the original in every correction (CA-01.6)', () => {
    expect(chainOf(4).every((event) => event.complexity === 'MEDIUM_HIGH')).toBe(true);
  });
});

describe('headOfStartChain', () => {
  it('is null for an empty chain', () => {
    expect(headOfStartChain([])).toBeNull();
  });

  it('is the original when there is no correction yet, with empty patient data', () => {
    const head = headOfStartChain([original()]);
    expect(head).toEqual(original());
    expect(patientDataOf(head!)).toEqual({ birthDate: null, weightTenthsKg: null });
  });

  it('is the last correction of a linear chain, and its data are the current ones', () => {
    const chain = chainOf(3);
    const head = headOfStartChain(chain);
    expect(head?.eventId).toBe(chain[3]?.eventId);
    expect(patientDataOf(head!)).toEqual({ birthDate: '1973-01-01', weightTenthsKg: 603 });
  });

  it('does not depend on the order of the list', () => {
    const chain = chainOf(5);
    expect(headOfStartChain([...chain].reverse())?.eventId).toBe(chain[5]?.eventId);
    expect(
      headOfStartChain([chain[3]!, chain[0]!, chain[5]!, chain[1]!, chain[4]!, chain[2]!])?.eventId,
    ).toBe(chain[5]?.eventId);
  });

  it('is null for a chain that is not linear', () => {
    const [root, first, second] = chainOf(2) as [StartEvent, StartEvent, StartEvent];
    // Dos originales.
    expect(
      headOfStartChain([root, { ...first, correctsEventId: null, correctionReason: null }]),
    ).toBeNull();
    // Una bifurcación: dos eventos corrigen al mismo.
    expect(
      headOfStartChain([root, first, { ...second, correctsEventId: root.eventId }]),
    ).toBeNull();
    // Un evento corrige a uno que no está en la cadena.
    expect(headOfStartChain([root, { ...first, correctsEventId: id('e', 99) }])).toBeNull();
    // Un identificador repetido.
    expect(headOfStartChain([root, first, first])).toBeNull();
    // Falta un eslabón: la segunda corrección apunta a una que no llegó.
    expect(headOfStartChain([root, second])).toBeNull();
  });

  it('keeps the cap of corrections far from the limits of the server', () => {
    expect(MAX_START_EVENTS).toBe(400);
    expect(MAX_START_EVENTS).toBeLessThanOrEqual(1000);
    expect(MAX_START_EVENTS * 2).toBeLessThanOrEqual(1000);
  });
});

describe('headOfStartChain · property', () => {
  it('finds the last correction of any linear chain in any order', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 25 }),
        fc.array(fc.integer({ min: 0, max: 1000 }), { minLength: 30, maxLength: 30 }),
        (saves, keys) => {
          const chain = chainOf(saves);
          const shuffled = chain
            .map((event, index) => ({ event, key: keys[index] ?? 0, index }))
            .sort((a, b) => a.key - b.key || a.index - b.index)
            .map(({ event }) => event);
          expect(headOfStartChain(shuffled)?.eventId).toBe(chain[saves]?.eventId);
        },
      ),
    );
  });
});
