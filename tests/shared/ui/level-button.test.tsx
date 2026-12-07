/**
 * Render tests for the level button: a `radio` that says its full name and whether it is checked,
 * with a touch target of at least 64 dp, and a selection that is not told by color alone.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { fireEvent, render, screen } from '@testing-library/react-native';

import { LEVEL_BUTTON_MIN_HEIGHT, LevelButton } from '../../../src/shared/ui/level-button';

jest.setTimeout(20_000);

const LABEL = 'Hospital de baja complejidad';

describe('LevelButton', () => {
  it('is a radio with its full name', async () => {
    await render(<LevelButton value="LOW" label={LABEL} selected={false} onSelect={jest.fn()} />);
    const button = screen.getByTestId('level-button-LOW');
    expect(button.props.accessibilityRole).toBe('radio');
    expect(button.props.accessibilityLabel).toBe(LABEL);
    expect(screen.getByText(LABEL)).toBeTruthy();
  });

  it.each([true, false])('tells the screen reader when checked is %s', async (selected) => {
    await render(
      <LevelButton value="LOW" label={LABEL} selected={selected} onSelect={jest.fn()} />,
    );
    expect(screen.getByTestId('level-button-LOW').props.accessibilityState).toMatchObject({
      checked: selected,
    });
  });

  it('hands over its value when selected', async () => {
    const onSelect = jest.fn();
    await render(
      <LevelButton value="MEDIUM_HIGH" label="Mediana/alta" selected={false} onSelect={onSelect} />,
    );
    await fireEvent.press(screen.getByTestId('level-button-MEDIUM_HIGH'));
    expect(onSelect).toHaveBeenCalledWith('MEDIUM_HIGH');
  });

  it('takes the testID it is given', async () => {
    await render(
      <LevelButton
        value="LOW"
        label={LABEL}
        selected={false}
        onSelect={jest.fn()}
        testID="level-low"
      />,
    );
    expect(screen.getByTestId('level-low')).toBeTruthy();
    expect(screen.queryByTestId('level-button-LOW')).toBeNull();
  });

  it('has a touch target of at least 64 dp', async () => {
    expect(LEVEL_BUTTON_MIN_HEIGHT).toBeGreaterThanOrEqual(64);
    await render(<LevelButton value="LOW" label={LABEL} selected={false} onSelect={jest.fn()} />);
    expect(screen.getByTestId('level-button-LOW')).toHaveStyle({
      minHeight: LEVEL_BUTTON_MIN_HEIGHT,
    });
  });

  it('shows the selection with a thicker border, not only with color', async () => {
    await render(<LevelButton value="LOW" label={LABEL} selected onSelect={jest.fn()} />);
    expect(screen.getByTestId('level-button-LOW')).toHaveStyle({ borderWidth: 3 });
    await render(
      <LevelButton value="MEDIUM_HIGH" label="Otro" selected={false} onSelect={jest.fn()} />,
    );
    expect(screen.getByTestId('level-button-MEDIUM_HIGH')).toHaveStyle({ borderWidth: 1 });
  });
});
