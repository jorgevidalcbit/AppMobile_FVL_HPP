/**
 * Render tests for the notice of the button «Contactar Hospital Padrino» (HU-13, CA-13.3, CA-13.4,
 * CA-13.11): the instruction without a number, the number as selectable text when the device cannot
 * dial, each one announced as an alert and dismissed with a «Cerrar» of at least 48 dp. Nothing shows
 * while the button works.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { fireEvent, render, screen } from '@testing-library/react-native';

import { PadrinoCallNotice } from '../../../../src/features/atencion/presentation/components/padrino-call-notice';
import { PADRINO_CALL_TEXTS } from '../../../../src/features/atencion/presentation/contact-texts';
import { minHeightOf } from '../../../support/tree';

jest.setTimeout(20_000);

describe('PadrinoCallNotice', () => {
  it('shows nothing while the button works', async () => {
    await render(<PadrinoCallNotice state={{ kind: 'idle' }} onDismiss={jest.fn()} />);
    expect(screen.queryByTestId('padrino-call-notice')).toBeNull();
  });

  it('tells to look in the directory when there is no number, with no number shown (CA-13.3)', async () => {
    await render(<PadrinoCallNotice state={{ kind: 'no-number' }} onDismiss={jest.fn()} />);
    expect(screen.getByTestId('padrino-call-notice-text')).toHaveTextContent(
      PADRINO_CALL_TEXTS.noNumber,
    );
    expect(screen.queryByTestId('padrino-call-number')).toBeNull();
  });

  it('shows the number as selectable text when the device cannot dial (CA-13.4)', async () => {
    await render(
      <PadrinoCallNotice
        state={{ kind: 'no-dialer', display: '+57 602 331 9090' }}
        onDismiss={jest.fn()}
      />,
    );
    expect(screen.getByTestId('padrino-call-notice-text')).toHaveTextContent(
      PADRINO_CALL_TEXTS.noDialer,
    );
    const number = screen.getByTestId('padrino-call-number');
    expect(number).toHaveTextContent('+57 602 331 9090');
    expect(number.props.selectable).toBe(true);
    expect(number.props.accessibilityLabel).toBe(
      PADRINO_CALL_TEXTS.numberLabel('+57 602 331 9090'),
    );
  });

  it('is announced as an alert that a screen reader reads when it appears (CA-13.11)', async () => {
    await render(<PadrinoCallNotice state={{ kind: 'no-number' }} onDismiss={jest.fn()} />);
    const text = screen.getByTestId('padrino-call-notice-text');
    expect(text.props.accessibilityRole).toBe('alert');
    expect(text.props.accessibilityLiveRegion).toBe('polite');
  });

  it('dismisses with «Cerrar», a touch target of at least 48 dp', async () => {
    const onDismiss = jest.fn();
    await render(<PadrinoCallNotice state={{ kind: 'no-number' }} onDismiss={onDismiss} />);
    const close = screen.getByTestId('padrino-call-notice-close');
    expect(minHeightOf(close)).toBeGreaterThanOrEqual(48);
    await fireEvent.press(close);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
