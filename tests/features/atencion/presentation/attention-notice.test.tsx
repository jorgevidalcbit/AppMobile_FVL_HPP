/**
 * Render tests for the notice under the header (HU-06, CA-06.2, CA-06.3, CA-06.10): the sentence of
 * the rules engine (MSG-12 or MSG-11) for the attention on screen only, read to a screen reader when
 * it appears, with a «Cerrar» of at least 48 dp that dismisses it, and nothing when there is no
 * notice or it belongs to another attention.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { AttentionNotice } from '../../../../src/features/atencion/presentation/components/attention-notice';
import { useAttentionStore } from '../../../../src/features/atencion/presentation/attention-store';
import { minHeightOf } from '../../../support/tree';

jest.setTimeout(20_000);

const MSG_12 = 'La nueva medición corresponde a Estadio I; la atención se mantiene en Estadio II.';

beforeEach(() => {
  useAttentionStore.setState({ notice: null, reevaluation: null });
});

describe('AttentionNotice', () => {
  it('shows nothing without a notice', async () => {
    await render(<AttentionNotice attentionId="a-1" />);
    expect(screen.queryByTestId('attention-notice')).toBeNull();
  });

  it('shows the sentence of the rules for its attention', async () => {
    useAttentionStore.getState().showNotice({ attentionId: 'a-1', text: MSG_12 });
    await render(<AttentionNotice attentionId="a-1" />);
    expect(screen.getByTestId('attention-notice-text')).toHaveTextContent(MSG_12);
  });

  it('shows nothing when the notice belongs to another attention', async () => {
    useAttentionStore.getState().showNotice({ attentionId: 'a-2', text: MSG_12 });
    await render(<AttentionNotice attentionId="a-1" />);
    expect(screen.queryByTestId('attention-notice')).toBeNull();
  });

  it('is an alert that a screen reader reads when it appears, in words (CA-06.10)', async () => {
    useAttentionStore.getState().showNotice({ attentionId: 'a-1', text: MSG_12 });
    await render(<AttentionNotice attentionId="a-1" />);
    const text = screen.getByTestId('attention-notice-text');
    expect(text.props.accessibilityRole).toBe('alert');
    expect(text.props.accessibilityLiveRegion).toBe('polite');
  });

  it('has a «Cerrar» button of at least 48 dp', async () => {
    useAttentionStore.getState().showNotice({ attentionId: 'a-1', text: MSG_12 });
    await render(<AttentionNotice attentionId="a-1" />);
    const close = screen.getByTestId('attention-notice-close');
    expect(close.props.accessibilityLabel).toBe('Cerrar');
    expect(minHeightOf(close)).toBeGreaterThanOrEqual(48);
  });

  it('dismisses the notice with «Cerrar»', async () => {
    useAttentionStore.getState().showNotice({ attentionId: 'a-1', text: MSG_12 });
    await render(<AttentionNotice attentionId="a-1" />);
    await fireEvent.press(screen.getByTestId('attention-notice-close'));
    expect(screen.queryByTestId('attention-notice')).toBeNull();
    expect(useAttentionStore.getState().notice).toBeNull();
  });

  it('shows a notice that arrives later, and its new text', async () => {
    await render(<AttentionNotice attentionId="a-1" />);
    expect(screen.queryByTestId('attention-notice')).toBeNull();
    await act(async () => {
      useAttentionStore
        .getState()
        .showNotice({ attentionId: 'a-1', text: 'Estadio III. Inicie manejo inmediato.' });
    });
    expect(screen.getByTestId('attention-notice-text')).toHaveTextContent(
      'Estadio III. Inicie manejo inmediato.',
    );
  });
});
