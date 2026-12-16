/**
 * Small label that tells which backend the app points to (environment and host). It is shown in dev
 * and qas so nobody mistakes one backend for another; in prd it renders nothing. It never captures
 * touches. Only the environment name and the host appear: no paths, tokens or keys.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  getEnvironment,
  type AppEnvironment,
  type Environment,
} from '../../core/config/environment';

const BACKGROUND: Readonly<Record<AppEnvironment, string>> = {
  dev: '#B45309',
  qas: '#1D4ED8',
  prd: '#15803D',
};

// Solo el host: la ruta completa no aporta y podría crecer o cambiar.
const hostOf = (apiBaseUrl: string): string => /^https?:\/\/([^/?#]+)/i.exec(apiBaseUrl)?.[1] ?? '';

export const environmentLabelText = ({ appEnvironment, apiBaseUrl }: Environment): string =>
  `${appEnvironment.toUpperCase()} · ${hostOf(apiBaseUrl)}`;

const readEnvironment = (): Environment | null => {
  try {
    return getEnvironment();
  } catch {
    // Sin configuración válida la app muestra su propia pantalla de error.
    return null;
  }
};

type Props = {
  // Solo para pruebas; en la app se lee de las variables EXPO_PUBLIC_*.
  readonly environment?: Environment | null;
};

export const EnvironmentLabel = ({ environment }: Props): ReactElement | null => {
  const insets = useSafeAreaInsets();
  const current = environment === undefined ? readEnvironment() : environment;
  if (current === null || current.appEnvironment === 'prd') {
    return null;
  }
  const text = environmentLabelText(current);
  return (
    <View style={[styles.container, { bottom: insets.bottom + 4 }]}>
      <View
        style={[styles.badge, { backgroundColor: BACKGROUND[current.appEnvironment] }]}
        accessible
        accessibilityLabel={`Ambiente ${text}`}
      >
        <Text variant="labelSmall" style={styles.text} numberOfLines={1}>
          {text}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    pointerEvents: 'none',
    zIndex: 10,
    elevation: 10,
  },
  badge: {
    maxWidth: '92%',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    opacity: 0.92,
  },
  text: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
});
