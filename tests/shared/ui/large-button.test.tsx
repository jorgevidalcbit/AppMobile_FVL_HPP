/**
 * Render tests for the large button: label as accessibility name, touch target of at least 64 dp
 * and a disabled state that is told to the screen reader.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { fireEvent, render, screen } from '@testing-library/react-native';

import { LARGE_BUTTON_MIN_HEIGHT, LargeButton } from '../../../src/shared/ui/large-button';

jest.setTimeout(20_000);

describe('LargeButton', () => {
  it('is a button named after its label', async () => {
    await render(<LargeButton label="Iniciar atención" onPress={jest.fn()} testID="go" />);
    const button = screen.getByTestId('go');
    expect(button.props.accessibilityRole).toBe('button');
    expect(button.props.accessibilityLabel).toBe('Iniciar atención');
    expect(screen.getByText('Iniciar atención')).toBeTruthy();
  });

  it('has a touch target of at least 64 dp', async () => {
    expect(LARGE_BUTTON_MIN_HEIGHT).toBeGreaterThanOrEqual(64);
    await render(<LargeButton label="Aceptar" onPress={jest.fn()} testID="go" />);
    expect(screen.getByTestId('go')).toHaveStyle({ minHeight: LARGE_BUTTON_MIN_HEIGHT });
  });

  it('calls onPress', async () => {
    const onPress = jest.fn();
    await render(<LargeButton label="Aceptar" onPress={onPress} testID="go" />);
    await fireEvent.press(screen.getByTestId('go'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does not call onPress when disabled, and says so to the screen reader', async () => {
    const onPress = jest.fn();
    await render(<LargeButton label="Aceptar" onPress={onPress} disabled testID="go" />);
    const button = screen.getByTestId('go');
    expect(button).toBeDisabled();
    expect(button.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('passes the accessibility hint along', async () => {
    await render(
      <LargeButton
        label="Aceptar"
        onPress={jest.fn()}
        accessibilityHint="Guarda la atención"
        testID="go"
      />,
    );
    expect(screen.getByTestId('go').props.accessibilityHint).toBe('Guarda la atención');
  });

  it.each(['primary', 'secondary'] as const)('renders the %s variant', async (variant) => {
    await render(<LargeButton label="Aceptar" onPress={jest.fn()} variant={variant} testID="go" />);
    expect(screen.getByText('Aceptar')).toBeTruthy();
  });
});
