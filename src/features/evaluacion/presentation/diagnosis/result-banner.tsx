/**
 * Banner of the result of P-05 (HU-04): an alert for «Hemorragia confirmada» (A) and an informative
 * one for «No cumple con la definición» (B). The result is told by icon and text, never by color
 * alone; A is announced at once (alert role, assertive) and B politely. It takes the screen reader
 * focus when it appears so the result is the first thing read (D4-16). The text of the notice
 * (MSG-08 or MSG-09) is the engine's.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useRef, type ReactElement } from 'react';
import {
  AccessibilityInfo,
  findNodeHandle,
  StyleSheet,
  View,
  type ViewInstance,
} from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import type { DiagnosisResult } from '../../../atencion';

export type ResultBannerProps = {
  readonly result: DiagnosisResult;
  readonly title: string;
  // El aviso del motor (MSG-08 o MSG-09); vacío si el motor no lo dio.
  readonly message: string | null;
};

export const ResultBanner = ({ result, title, message }: ResultBannerProps): ReactElement => {
  const confirmed = result === 'CONFIRMED';
  const ref = useRef<ViewInstance>(null);

  useEffect(() => {
    // Mejor esfuerzo: sin lector de pantalla o sin el nodo no pasa nada.
    try {
      const target = ref.current;
      const handle = target === null ? undefined : findNodeHandle(target);
      if (typeof handle === 'number') {
        AccessibilityInfo.setAccessibilityFocus(handle);
      }
    } catch {
      // El foco inicial es una ayuda, no una condición.
    }
  }, []);

  return (
    <View
      ref={ref}
      accessible
      accessibilityRole={confirmed ? 'alert' : 'summary'}
      accessibilityLabel={message === null ? title : `${title}. ${message}`}
      accessibilityLiveRegion={confirmed ? 'assertive' : 'polite'}
      style={[styles.banner, confirmed ? styles.alert : styles.info]}
      testID="diagnosis-banner"
    >
      <MaterialCommunityIcons
        name={confirmed ? 'alert-octagon' : 'information-outline'}
        size={32}
        color={confirmed ? colors.statusErrorText : colors.statusNeutralText}
        importantForAccessibility="no"
      />
      <View style={styles.texts}>
        <Text
          variant="headlineSmall"
          style={[styles.title, confirmed ? styles.alertText : styles.infoText]}
          testID="diagnosis-title"
        >
          {title}
        </Text>
        {message === null ? null : (
          <Text
            variant="bodyLarge"
            style={confirmed ? styles.alertText : styles.infoText}
            testID="diagnosis-message"
          >
            {message}
          </Text>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    padding: 16,
    borderRadius: 16,
  },
  alert: {
    backgroundColor: colors.statusError,
  },
  info: {
    backgroundColor: colors.statusNeutral,
  },
  texts: {
    flex: 1,
    gap: 6,
  },
  title: {
    fontWeight: '700',
  },
  alertText: {
    color: colors.statusErrorText,
  },
  infoText: {
    color: colors.statusNeutralText,
  },
});
