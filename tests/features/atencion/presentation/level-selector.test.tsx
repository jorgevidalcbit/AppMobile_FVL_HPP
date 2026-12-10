/**
 * Render tests for the level selector of P-01: two buttons in a radio group, nothing preselected,
 * each one with its full name and its state (CA-01.1, CA-01.8).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { fireEvent, render, screen } from '@testing-library/react-native';

import { LevelSelector } from '../../../../src/features/atencion/presentation/components/level-selector';

jest.setTimeout(20_000);

describe('LevelSelector', () => {
  it('has two buttons and no value preselected (CA-01.1)', async () => {
    await render(<LevelSelector value={null} onChange={jest.fn()} />);
    for (const id of ['level-low', 'level-medium-high']) {
      expect(screen.getByTestId(id).props.accessibilityState).toMatchObject({ checked: false });
      expect(screen.getByTestId(id).props.accessibilityRole).toBe('radio');
    }
  });

  it('announces the full name of each button (CA-01.8)', async () => {
    await render(<LevelSelector value={null} onChange={jest.fn()} />);
    expect(screen.getByLabelText('Hospital de baja complejidad')).toBeTruthy();
    expect(screen.getByLabelText('Hospital de mediana / alta complejidad')).toBeTruthy();
  });

  it('groups them as a radio group with a name', async () => {
    await render(<LevelSelector value={null} onChange={jest.fn()} />);
    const group = screen.getByTestId('level-selector');
    expect(group.props.accessibilityRole).toBe('radiogroup');
    expect(group.props.accessibilityLabel).toBe(
      'Seleccione el nivel de complejidad para cargar la ruta clínica y las intervenciones habilitadas',
    );
  });

  it.each([
    ['LOW', 'level-low', 'level-medium-high'],
    ['MEDIUM_HIGH', 'level-medium-high', 'level-low'],
  ] as const)('checks only %s when it is the value', async (value, checked, unchecked) => {
    await render(<LevelSelector value={value} onChange={jest.fn()} />);
    expect(screen.getByTestId(checked).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByTestId(unchecked).props.accessibilityState).toMatchObject({
      checked: false,
    });
  });

  it.each([
    ['level-low', 'LOW'],
    ['level-medium-high', 'MEDIUM_HIGH'],
  ] as const)('hands over the level of %s', async (id, level) => {
    const onChange = jest.fn();
    await render(<LevelSelector value={null} onChange={onChange} />);
    await fireEvent.press(screen.getByTestId(id));
    expect(onChange).toHaveBeenCalledWith(level);
  });

  it('does not fail when asked to move the screen reader focus', async () => {
    const { rerender } = await render(
      <LevelSelector value={null} onChange={jest.fn()} focusSignal={0} />,
    );
    await rerender(<LevelSelector value={null} onChange={jest.fn()} focusSignal={1} />);
    await rerender(<LevelSelector value={null} onChange={jest.fn()} focusSignal={2} />);
    expect(screen.getByTestId('level-selector')).toBeTruthy();
  });
});
