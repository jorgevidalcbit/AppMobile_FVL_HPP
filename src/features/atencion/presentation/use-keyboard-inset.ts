/**
 * Height that the keyboard covers at the bottom of the screen, on iOS only. The number keyboards of
 * iOS have no «Listo» key and are drawn over the screen, so P-02 lifts its footer by this height to
 * keep «Continuar» reachable. On Android the layout is moved by `KeyboardAvoidingView`, as in the
 * sign-in forms, and this hook answers 0.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { useEffect, useState } from 'react';
import { Keyboard, Platform, type KeyboardEvent } from 'react-native';

export const useKeyboardInset = (): number => {
  const [height, setHeight] = useState(0);

  useEffect(() => {
    if (Platform.OS !== 'ios') {
      return undefined;
    }
    const show = Keyboard.addListener('keyboardWillShow', (event: KeyboardEvent) => {
      setHeight(event.endCoordinates.height);
    });
    const hide = Keyboard.addListener('keyboardWillHide', () => {
      setHeight(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return height;
};
