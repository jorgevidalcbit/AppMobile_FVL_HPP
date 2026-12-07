/**
 * Tests for the in-memory draft of the evaluation (HU-03): it belongs to ONE attention, survives the
 * trip to P-04 and back (D3-18), keeps the confirmations of the ranges and is thrown away on demand.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { ENGINE_KEY } from '../../../../src/features/atencion';
import { useEvaluationDraftStore } from '../../../../src/features/evaluacion/presentation/evaluation-draft-store';
import {
  EMPTY_FORM,
  setText,
} from '../../../../src/features/evaluacion/presentation/evaluation-form';

const store = () => useEvaluationDraftStore.getState();

beforeEach(() => {
  store().clear();
});

describe('useEvaluationDraftStore', () => {
  it('starts empty and without an attention', () => {
    expect(store().attentionId).toBeNull();
    expect(store().form).toEqual(EMPTY_FORM);
    expect(store().confirmations).toEqual({});
  });

  it('begins the draft of an attention', () => {
    store().begin('a-1');
    expect(store().attentionId).toBe('a-1');
    expect(store().form).toEqual(EMPTY_FORM);
  });

  it('keeps what was typed when the same attention begins again (back from P-04)', () => {
    store().begin('a-1');
    store().update((form) => setText(form, 'heartRate', '120'));
    store().begin('a-1');
    expect(store().form.texts.heartRate).toBe('120');
  });

  it('throws away the draft of another attention when a new one begins', () => {
    store().begin('a-1');
    store().update((form) => setText(form, 'heartRate', '120'));
    store().confirmRanges([{ field: 'heartRate', value: 250, text: 'fuera de rango' }]);
    store().begin('a-2');
    expect(store().attentionId).toBe('a-2');
    expect(store().form).toEqual(EMPTY_FORM);
    expect(store().confirmations).toEqual({});
  });

  it('updates the form from the previous one', () => {
    store().begin('a-1');
    store().update((form) => setText(form, 'systolic', '100'));
    store().update((form) => setText(form, 'diastolic', '60'));
    expect(store().form.texts.systolic).toBe('100');
    expect(store().form.texts.diastolic).toBe('60');
  });

  it('keeps the confirmed value of each range warning under the key of the engine', () => {
    store().begin('a-1');
    store().confirmRanges([{ field: 'systolic', value: 260, text: 'fuera de rango' }]);
    store().confirmRanges([{ field: 'bleedingMl', value: 3500, text: 'fuera de rango' }]);
    expect(store().confirmations).toEqual({
      [ENGINE_KEY.systolic]: 260,
      [ENGINE_KEY.bleedingMl]: 3500,
    });
  });

  it('clears the draft, the confirmations and the attention', () => {
    store().begin('a-1');
    store().update((form) => setText(form, 'heartRate', '120'));
    store().confirmRanges([{ field: 'heartRate', value: 250, text: 'fuera de rango' }]);
    store().clear();
    expect(store().attentionId).toBeNull();
    expect(store().form).toEqual(EMPTY_FORM);
    expect(store().confirmations).toEqual({});
  });
});
