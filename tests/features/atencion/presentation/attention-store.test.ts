/**
 * Tests for the in-memory attention state: it only remembers which attention is open, whether the
 * list of open attentions changed and (HU-06) the screen a reevaluation was started from and the
 * notice the rules gave when it was saved. Nothing clinical is kept.
 *
 * @author Jorge Vidal Orozco
 * @version 1.2.0
 */

import { useAttentionStore } from '../../../../src/features/atencion/presentation/attention-store';

const ORIGIN = { attentionId: 'a1', route: '/atencion/a1/severidad', screen: 'P-06' };

describe('useAttentionStore', () => {
  beforeEach(() =>
    useAttentionStore.setState({
      currentAttentionId: null,
      listVersion: 0,
      reevaluation: null,
      notice: null,
    }),
  );

  it('starts without an open attention, a reevaluation or a notice', () => {
    const state = useAttentionStore.getState();
    expect(state.currentAttentionId).toBeNull();
    expect(state.reevaluation).toBeNull();
    expect(state.notice).toBeNull();
  });

  it('remembers the open attention and forgets it when leaving', () => {
    useAttentionStore.getState().open('a1');
    expect(useAttentionStore.getState().currentAttentionId).toBe('a1');
    useAttentionStore.getState().leave();
    expect(useAttentionStore.getState().currentAttentionId).toBeNull();
  });

  it('counts the changes of the list of open attentions', () => {
    expect(useAttentionStore.getState().listVersion).toBe(0);
    useAttentionStore.getState().touchList();
    useAttentionStore.getState().touchList();
    expect(useAttentionStore.getState().listVersion).toBe(2);
  });

  it('keeps no clinical data: the id, the counter, the origin of a reevaluation and a notice', () => {
    const data = Object.entries(useAttentionStore.getState())
      .filter(([, value]) => typeof value !== 'function')
      .map(([key]) => key);
    expect(data.sort()).toEqual(['currentAttentionId', 'listVersion', 'notice', 'reevaluation']);
  });
});

describe('useAttentionStore · reevaluation (HU-06)', () => {
  beforeEach(() => useAttentionStore.setState({ reevaluation: null, notice: null }));

  it('remembers where a reevaluation started and forgets it when it ends', () => {
    useAttentionStore.getState().beginReevaluation(ORIGIN);
    expect(useAttentionStore.getState().reevaluation).toEqual(ORIGIN);
    useAttentionStore.getState().endReevaluation();
    expect(useAttentionStore.getState().reevaluation).toBeNull();
  });

  it('keeps the notice until it is closed, and closing it keeps the rest', () => {
    useAttentionStore.getState().beginReevaluation(ORIGIN);
    useAttentionStore.getState().showNotice({ attentionId: 'a1', text: 'Aviso del motor' });
    expect(useAttentionStore.getState().notice).toEqual({
      attentionId: 'a1',
      text: 'Aviso del motor',
    });
    useAttentionStore.getState().dismissNotice();
    expect(useAttentionStore.getState().notice).toBeNull();
    expect(useAttentionStore.getState().reevaluation).toEqual(ORIGIN);
  });

  it('forgets the origin and the notice when leaving the attention', () => {
    useAttentionStore.getState().open('a1');
    useAttentionStore.getState().beginReevaluation(ORIGIN);
    useAttentionStore.getState().showNotice({ attentionId: 'a1', text: 'Aviso' });
    useAttentionStore.getState().leave();
    expect(useAttentionStore.getState()).toMatchObject({
      currentAttentionId: null,
      reevaluation: null,
      notice: null,
    });
  });
});
