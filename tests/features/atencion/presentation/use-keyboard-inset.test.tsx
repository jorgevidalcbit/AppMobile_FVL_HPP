/**
 * Verifies that `useKeyboardInset` lifts form screens by the soft keyboard height on both iOS
 * (`keyboardWillShow` / `keyboardWillHide`) and Android (`keyboardDidShow` / `keyboardDidHide`),
 * returning to 0 when the keyboard closes and removing listeners on unmount.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import { act, renderHook } from '@testing-library/react-native';
import { Keyboard, Platform, type KeyboardEvent } from 'react-native';

import { useKeyboardInset } from '../../../../src/features/atencion/presentation/use-keyboard-inset';

type Listener = (event: KeyboardEvent) => void;

const listeners = new Map<string, Listener>();
const remove = jest.fn();
const originalOs = Platform.OS;

const setPlatformOs = (os: 'ios' | 'android'): void => {
  Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
};

beforeEach(() => {
  listeners.clear();
  remove.mockReset();
  setPlatformOs(originalOs as 'ios' | 'android');
  jest.spyOn(Keyboard, 'addListener').mockImplementation(((name: string, listener: Listener) => {
    listeners.set(name, listener);
    return { remove };
  }) as unknown as typeof Keyboard.addListener);
});

afterEach(() => {
  setPlatformOs(originalOs as 'ios' | 'android');
  jest.restoreAllMocks();
});

const emit = (name: string, height = 0): void => {
  listeners.get(name)?.({ endCoordinates: { height } } as KeyboardEvent);
};

describe('useKeyboardInset', () => {
  it('on iOS lifts by keyboardWillShow height and returns to 0 on keyboardWillHide', async () => {
    setPlatformOs('ios');
    const { result, unmount } = await renderHook(() => useKeyboardInset());
    expect(result.current).toBe(0);

    await act(async () => {
      emit('keyboardWillShow', 291);
    });
    expect(result.current).toBe(291);

    await act(async () => {
      emit('keyboardWillHide');
    });
    expect(result.current).toBe(0);

    await unmount();
    expect(remove).toHaveBeenCalledTimes(2);
  });

  it('on Android lifts by keyboardDidShow height and returns to 0 on keyboardDidHide', async () => {
    setPlatformOs('android');
    const { result, unmount } = await renderHook(() => useKeyboardInset());
    expect(result.current).toBe(0);

    await act(async () => {
      emit('keyboardDidShow', 318);
    });
    expect(result.current).toBe(318);

    await act(async () => {
      emit('keyboardDidHide');
    });
    expect(result.current).toBe(0);

    await unmount();
    expect(remove).toHaveBeenCalledTimes(2);
  });
});
