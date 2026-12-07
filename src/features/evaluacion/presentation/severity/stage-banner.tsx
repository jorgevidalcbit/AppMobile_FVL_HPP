/**
 * Banner of the stage of P-06 (HU-07): «Estadio II» with the color of the stage and the notice
 * MSG-11 of the rules engine. The stage is told by icon, text and color, never by color alone; it
 * is an alert announced at once (assertive) and takes the screen reader focus when it appears, so
 * the stage and the order «Inicie manejo inmediato» are the first thing read (D7-18). The text of
 * the notice is the engine's.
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
import type { Stage } from '../../../atencion';

export type StageBannerProps = {
  readonly stage: Stage;
  // «Estadio II», de los textos de la interfaz.
  readonly title: string;
  // MSG-11 tal como lo dio el motor; vacío si el motor no lo dio.
  readonly message: string | null;
};

const BACKGROUNDS: Readonly<Record<Stage, string>> = {
  1: colors.stage1,
  2: colors.stage2,
  3: colors.stage3,
};

export const StageBanner = ({ stage, title, message }: StageBannerProps): ReactElement => {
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
      accessibilityRole="alert"
      accessibilityLabel={message === null ? title : `${title}. ${message}`}
      accessibilityLiveRegion="assertive"
      style={[styles.banner, { backgroundColor: BACKGROUNDS[stage] }]}
      testID="severity-banner"
    >
      <MaterialCommunityIcons
        name="alert-octagon"
        size={32}
        color={colors.stageText}
        importantForAccessibility="no"
      />
      <View style={styles.texts}>
        <Text variant="headlineSmall" style={styles.title} testID="severity-stage">
          {title}
        </Text>
        {message === null ? null : (
          <Text variant="bodyLarge" style={styles.message} testID="severity-message">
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
  texts: {
    flex: 1,
    gap: 6,
  },
  title: {
    color: colors.stageText,
    fontWeight: '700',
  },
  message: {
    color: colors.stageText,
  },
});
