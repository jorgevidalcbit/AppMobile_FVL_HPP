/**
 * Tests for the steps A, B and C of the stage protocol in the domain (HU-14): the event, the
 * medicines and their numbering, the voids (a mistake is never erased: a new event voids the wrong
 * one), what is still valid and what the rules read from it (D14-04, D14-09).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  activeCountOf,
  activeMarksOf,
  ENGINE_KEY_OF_ITEM,
  engineMarkingsOf,
  findVoidable,
  isMedicine,
  isMisoprostolRoute,
  isTreatmentItem,
  LETTER_OF_ITEM,
  MAX_TREATMENT_EVENTS,
  MEDICINES,
  MISOPROSTOL_ROUTES,
  newTreatmentMark,
  newTreatmentVoid,
  nextOrdinalOf,
  STEP_LETTERS,
  TREATMENT_ITEMS,
  TREATMENT_VOID_REASON,
  type MisoprostolRoute,
  type TreatmentEvent,
  type TreatmentItem,
} from '../../../../src/features/atencion/domain';

const mark = (
  eventId: string,
  item: TreatmentItem,
  occurredAt: number,
  extra: { route?: MisoprostolRoute | null; ordinal?: number | null } = {},
): TreatmentEvent =>
  newTreatmentMark({
    eventId,
    attentionId: 'a1',
    userId: 'user-1',
    occurredAt,
    offsetMin: -300,
    item,
    route: extra.route ?? null,
    ordinal: extra.ordinal ?? null,
  });

const voidOf = (eventId: string, target: TreatmentEvent, occurredAt: number): TreatmentEvent =>
  newTreatmentVoid({ eventId, target, userId: 'user-1', occurredAt, offsetMin: -300 });

describe('catalog', () => {
  it('knows the ten items, the four medicines, the three letters and the two routes', () => {
    expect(TREATMENT_ITEMS).toHaveLength(10);
    expect(MEDICINES).toEqual(['OXYTOCIN', 'METHYLERGONOVINE', 'MISOPROSTOL', 'TRANEXAMIC_ACID']);
    expect(STEP_LETTERS).toEqual(['A', 'B', 'C']);
    expect(MISOPROSTOL_ROUTES).toEqual(['SUBLINGUAL', 'INTRARRECTAL']);
    expect(TREATMENT_VOID_REASON).toBe('ERROR_DE_REGISTRO');
    expect(MAX_TREATMENT_EVENTS).toBe(200);
  });

  it('gives every item a letter and a distinct key of the rules', () => {
    for (const item of TREATMENT_ITEMS) {
      expect(STEP_LETTERS).toContain(LETTER_OF_ITEM[item]);
    }
    const keys = TREATMENT_ITEMS.map((item) => ENGINE_KEY_OF_ITEM[item]);
    expect(new Set(keys).size).toBe(TREATMENT_ITEMS.length);
    expect(LETTER_OF_ITEM.AIRWAY).toBe('A');
    expect(LETTER_OF_ITEM.VENTILATION).toBe('B');
    expect(LETTER_OF_ITEM.UTERINE_MASSAGE).toBe('C');
  });

  it('tells medicines from steps and validates the values that arrive', () => {
    expect(isMedicine('OXYTOCIN')).toBe(true);
    expect(isMedicine('AIRWAY')).toBe(false);
    expect(isTreatmentItem('FLUID_BOLUS')).toBe(true);
    expect(isTreatmentItem('fluid_bolus')).toBe(false);
    expect(isTreatmentItem(null)).toBe(false);
    expect(isMisoprostolRoute('SUBLINGUAL')).toBe(true);
    expect(isMisoprostolRoute('ORAL')).toBe(false);
  });
});

describe('events', () => {
  it('has the hour, the offset, the item, the route and the number, and is not yet saved', () => {
    expect(mark('t1', 'MISOPROSTOL', 1_000, { route: 'SUBLINGUAL', ordinal: 1 })).toEqual({
      eventId: 't1',
      attentionId: 'a1',
      occurredAt: 1_000,
      offsetMin: -300,
      userId: 'user-1',
      item: 'MISOPROSTOL',
      route: 'SUBLINGUAL',
      ordinal: 1,
      correctsEventId: null,
      recordedSeq: null,
    });
  });

  it('carries no dose and nothing of the patient (D14-05)', () => {
    expect(Object.keys(mark('t1', 'OXYTOCIN', 1, { ordinal: 1 }))).toEqual([
      'eventId',
      'attentionId',
      'occurredAt',
      'offsetMin',
      'userId',
      'item',
      'route',
      'ordinal',
      'correctsEventId',
      'recordedSeq',
    ]);
  });

  it('makes a void that repeats the item, the route and the number and points at the wrong one', () => {
    const wrong = mark('t1', 'MISOPROSTOL', 1_000, { route: 'INTRARRECTAL', ordinal: 2 });
    expect(voidOf('v1', wrong, 2_000)).toEqual({
      eventId: 'v1',
      attentionId: 'a1',
      occurredAt: 2_000,
      offsetMin: -300,
      userId: 'user-1',
      item: 'MISOPROSTOL',
      route: 'INTRARRECTAL',
      ordinal: 2,
      correctsEventId: 't1',
      recordedSeq: null,
    });
  });
});

describe('activeMarksOf, activeCountOf and findVoidable', () => {
  const first = mark('t1', 'OXYTOCIN', 100, { ordinal: 1 });
  const second = mark('t2', 'OXYTOCIN', 300, { ordinal: 2 });
  const airway = mark('t3', 'AIRWAY', 200);

  it('lists the marks that nobody voided, oldest first', () => {
    expect(activeMarksOf([second, airway, first]).map((event) => event.eventId)).toEqual([
      't1',
      't3',
      't2',
    ]);
    expect(activeMarksOf([first, second, airway], 'OXYTOCIN')).toHaveLength(2);
  });

  it('leaves out a voided mark and the void itself', () => {
    const events = [first, second, voidOf('v1', first, 400)];
    expect(activeMarksOf(events).map((event) => event.eventId)).toEqual(['t2']);
    expect(activeCountOf(events, 'OXYTOCIN')).toBe(1);
    expect(activeCountOf(events, 'AIRWAY')).toBe(0);
  });

  it('finds a mark that can be voided, and only while nobody voided it', () => {
    const events = [first, airway];
    expect(findVoidable(events, 't1')).toEqual(first);
    expect(findVoidable(events, 'nope')).toBeNull();
    const voided = [...events, voidOf('v1', first, 500)];
    expect(findVoidable(voided, 't1')).toBeNull();
    // Un evento de anulación no se puede anular.
    expect(findVoidable(voided, 'v1')).toBeNull();
  });
});

describe('nextOrdinalOf', () => {
  it('gives no number to a step', () => {
    expect(nextOrdinalOf([], 'AIRWAY')).toBeNull();
  });

  it('starts at 1 and follows the largest used, voided or not, so a number is never repeated', () => {
    expect(nextOrdinalOf([], 'OXYTOCIN')).toBe(1);
    const first = mark('t1', 'OXYTOCIN', 100, { ordinal: 1 });
    const second = mark('t2', 'OXYTOCIN', 200, { ordinal: 2 });
    expect(nextOrdinalOf([first], 'OXYTOCIN')).toBe(2);
    expect(nextOrdinalOf([first, second, voidOf('v1', second, 300)], 'OXYTOCIN')).toBe(3);
    // Otro medicamento lleva su propia cuenta.
    expect(nextOrdinalOf([first, second], 'METHYLERGONOVINE')).toBe(1);
  });
});

describe('engineMarkingsOf (what the rules read, D14-04)', () => {
  it('has nothing without marks', () => {
    expect(engineMarkingsOf([])).toEqual({ datos: {}, marcas: {} });
  });

  it('marks each item done with the hour of its FIRST valid mark', () => {
    const events = [
      mark('t1', 'TRANEXAMIC_ACID', 1_000, { ordinal: 1 }),
      mark('t2', 'TRANEXAMIC_ACID', 5_000, { ordinal: 2 }),
      mark('t3', 'AIRWAY', 2_000),
    ];
    expect(engineMarkingsOf(events)).toEqual({
      datos: { acido_tranexamico: true, via_aerea: true },
      marcas: { acido_tranexamico: 1_000, via_aerea: 2_000 },
    });
  });

  it('does not count a voided mark, and takes the next valid one as the first', () => {
    const wrong = mark('t1', 'TRANEXAMIC_ACID', 1_000, { ordinal: 1 });
    const right = mark('t2', 'TRANEXAMIC_ACID', 4_000, { ordinal: 2 });
    expect(engineMarkingsOf([wrong, voidOf('v1', wrong, 2_000)]).datos).toEqual({});
    expect(engineMarkingsOf([wrong, right, voidOf('v1', wrong, 2_000)]).marcas).toEqual({
      acido_tranexamico: 4_000,
    });
  });
});
