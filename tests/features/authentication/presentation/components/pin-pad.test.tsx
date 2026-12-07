/**
 * Render tests for the PIN pad: every key is a labelled button of at least 64 dp with its own
 * testID, the typed count is a polite live region and no label ever carries the digits typed.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { fireEvent, render, screen } from '@testing-library/react-native';

import {
  KEY_HEIGHT,
  KEY_WIDTH,
  PinBoxes,
  PinPad,
} from '../../../../../src/features/authentication/presentation/components/pin-pad';

jest.setTimeout(20_000);

const MIN_TOUCH_TARGET_DP = 64;
const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

describe('PinPad', () => {
  it('has ten digit keys and the delete key, each a labelled button with its testID', async () => {
    await render(<PinPad onDigit={jest.fn()} onDelete={jest.fn()} disabled={false} />);
    for (const digit of DIGITS) {
      const key = screen.getByTestId(`pin-pad-digit-${digit}`);
      expect(key.props.accessibilityRole).toBe('button');
      expect(key.props.accessibilityLabel).toBe(`Dígito ${digit}`);
    }
    const remove = screen.getByTestId('pin-pad-delete');
    expect(remove.props.accessibilityRole).toBe('button');
    expect(remove.props.accessibilityLabel).toBe('Borrar último dígito');
    expect(screen.getAllByRole('button')).toHaveLength(11);
  });

  it('gives every key a touch target of at least 64 dp (CA-E05.7)', () => {
    expect(KEY_HEIGHT).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET_DP);
    expect(KEY_WIDTH).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET_DP);
  });

  it('applies that size to the rendered keys', async () => {
    await render(<PinPad onDigit={jest.fn()} onDelete={jest.fn()} disabled={false} />);
    expect(screen.getByTestId('pin-pad-digit-5')).toHaveStyle({
      width: KEY_WIDTH,
      height: KEY_HEIGHT,
    });
    expect(screen.getByTestId('pin-pad-delete')).toHaveStyle({ height: KEY_HEIGHT });
  });

  it('hands over the digit and the delete press', async () => {
    const onDigit = jest.fn();
    const onDelete = jest.fn();
    await render(<PinPad onDigit={onDigit} onDelete={onDelete} disabled={false} />);
    await fireEvent.press(screen.getByTestId('pin-pad-digit-7'));
    await fireEvent.press(screen.getByTestId('pin-pad-delete'));
    expect(onDigit).toHaveBeenCalledWith('7');
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('disables every key, and reports it to the screen reader, when disabled', async () => {
    const onDigit = jest.fn();
    await render(<PinPad onDigit={onDigit} onDelete={jest.fn()} disabled />);
    for (const digit of DIGITS) {
      const key = screen.getByTestId(`pin-pad-digit-${digit}`);
      expect(key).toBeDisabled();
      expect(key.props.accessibilityState).toMatchObject({ disabled: true });
    }
    await fireEvent.press(screen.getByTestId('pin-pad-digit-1'));
    expect(onDigit).not.toHaveBeenCalled();
  });
});

describe('PinBoxes', () => {
  it.each([0, 1, 3, 4])(
    'announces %i typed digits as a count, never the digits',
    async (filled) => {
      await render(<PinBoxes filled={filled} />);
      const boxes = screen.getByTestId('pin-boxes');
      expect(boxes.props.accessibilityLabel).toBe(`${filled} de 4 dígitos ingresados`);
      expect(boxes.props.accessibilityLiveRegion).toBe('polite');
    },
  );
});
