/**
 * The footer of P-02 is lifted by the height of the iOS keyboard, whose number pad has no «Listo»
 * key, and goes back down when the keyboard closes. On Android the hook answers 0.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { act, renderHook } from '@testing-library/react-native';
import { Keyboard, Platform, type KeyboardEvent } from 'react-native';

import { useKeyboardInset } from '../../../../src/features/atencion/presentation/use-keyboard-inset';

type Listener = (event: KeyboardEvent) => void;

const listeners = new Map<string, Listener>();
const remove = jest.fn();

beforeEach(() => {
  listeners.clear();
  remove.mockReset();
  jest.spyOn(Keyboard, 'addListener').mockImplementation(((name: string, listener: Listener) => {
    listeners.set(name, listener);
    return { remove };
  }) as unknown as typeof Keyboard.addListener);
});

afterEach(() => {
  jest.restoreAllMocks();
});

const emit = (name: string, height = 0): void => {
  listeners.get(name)?.({ endCoordinates: { height } } as KeyboardEvent);
};

describe('useKeyboardInset', () => {
  const onIos = Platform.OS === 'ios' ? it : it.skip;
  const onAndroid = Platform.OS === 'android' ? it : it.skip;

  onIos('answers 0 until the keyboard opens, then its height, then 0 again', async () => {
    const { result } = await renderHook(() => useKeyboardInset());
    expect(result.current).toBe(0);
    await act(async () => {
      emit('keyboardWillShow', 291);
    });
    expect(result.current).toBe(291);
    await act(async () => {
      emit('keyboardWillHide');
    });
    expect(result.current).toBe(0);
  });

  onIos('stops listening when the screen goes away', async () => {
    const { unmount } = await renderHook(() => useKeyboardInset());
    await unmount();
    expect(remove).toHaveBeenCalledTimes(2);
  });

  onAndroid(
    'does not listen and answers 0, because the layout is moved by the avoider',
    async () => {
      const { result } = await renderHook(() => useKeyboardInset());
      expect(result.current).toBe(0);
      expect(Keyboard.addListener).not.toHaveBeenCalled();
    },
  );
});
