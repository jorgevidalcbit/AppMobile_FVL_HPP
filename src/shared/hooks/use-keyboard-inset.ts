/**
 * Height that the soft keyboard covers at the bottom of the screen, on both iOS and Android.
 *
 * On iOS it listens to `keyboardWillShow` / `keyboardWillHide` so the footer and scroll area lift
 * in sync with the keyboard animation. On Android (including Android 15+ edge-to-edge where
 * `adjustResize` and `KeyboardAvoidingView` do not reliably resize the screen), it listens to
 * `keyboardDidShow` / `keyboardDidHide` so the root container lifts by the exact IME height and
 * returns to 0 when dismissed.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import { useEffect, useState } from 'react';
import { Keyboard, Platform, type KeyboardEvent } from 'react-native';

export const useKeyboardInset = (): number => {
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, (event: KeyboardEvent) => {
      setHeight(event.endCoordinates.height);
    });
    const hide = Keyboard.addListener(hideEvent, () => {
      setHeight(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return height;
};
