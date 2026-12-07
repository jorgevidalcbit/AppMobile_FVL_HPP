/**
 * Main action of the home screen: one tap from the home screen opens the screen where the
 * complexity level of the hospital is chosen (CA-E05.8). It is the primary button of the screen
 * and it has no intermediate step, confirmation or form before it.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { Button } from 'react-native-paper';

import { colors } from '../../../core/theme';

export const START_ATTENTION_LABEL = 'Iniciar atención';
export const START_ATTENTION_ROUTE = '/atencion/nueva';

type StartAttentionButtonProps = {
  // Solo para pruebas y futuras entradas: por defecto abre la pantalla de nivel de complejidad.
  readonly onPress?: () => void;
};

const openNewAttention = (): void => router.push(START_ATTENTION_ROUTE);

export const StartAttentionButton = ({
  onPress = openNewAttention,
}: StartAttentionButtonProps): ReactElement => (
  <Button
    mode="contained"
    onPress={onPress}
    icon={({ size, color }) => (
      <MaterialCommunityIcons name="plus-circle-outline" size={size} color={color} />
    )}
    buttonColor={colors.authAction}
    textColor={colors.authOnAction}
    style={styles.button}
    contentStyle={styles.content}
    labelStyle={styles.label}
    accessibilityRole="button"
    accessibilityLabel={START_ATTENTION_LABEL}
    testID="start-attention-button"
  >
    {START_ATTENTION_LABEL}
  </Button>
);

// Alto cómodo para tocar con guantes o con prisa; supera el mínimo táctil de 48 dp.
export const START_ATTENTION_MIN_HEIGHT = 56;

const styles = StyleSheet.create({
  button: {
    borderRadius: 28,
  },
  content: {
    minHeight: START_ATTENTION_MIN_HEIGHT,
    flexDirection: 'row-reverse',
  },
  label: {
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: 0,
  },
});
