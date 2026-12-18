/**
 * Frame that tells which backend the app points to (environment and host) with a thin strip right
 * under the status bar. It exists in dev and qas so nobody mistakes one backend for another; in prd
 * it renders its children untouched, with no extra view. Only the environment name and the host
 * appear: no paths, tokens or keys.
 *
 * The strip takes its own space, so it never covers content. The status bar is already above the
 * screens it pushes down, so they see a top inset of zero. A window of its own (a `Modal` with a
 * translucent status bar) needs the real insets: it reads them with `useWindowInsets`.
 *
 * @author Jorge Vidal Orozco
 * @version 2.0.0
 */

import { createContext, useContext, useMemo, type ReactElement, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import {
  SafeAreaInsetsContext,
  useSafeAreaInsets,
  type EdgeInsets,
} from 'react-native-safe-area-context';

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

const STRIP_HEIGHT = 20;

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

// Los márgenes reales de la ventana: dentro del marco las pantallas ven el superior en cero.
const WindowInsetsContext = createContext<EdgeInsets | null>(null);

export const useWindowInsets = (): EdgeInsets => {
  const window = useContext(WindowInsetsContext);
  const insets = useSafeAreaInsets();
  return window ?? insets;
};

type Props = {
  readonly children: ReactNode;
  // Solo para pruebas; en la app se lee de las variables EXPO_PUBLIC_*.
  readonly environment?: Environment | null;
};

export const EnvironmentFrame = ({ children, environment }: Props): ReactElement => {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const belowStrip = useMemo<EdgeInsets>(() => ({ ...insets, top: 0 }), [insets]);
  const current = environment === undefined ? readEnvironment() : environment;
  if (current === null || current.appEnvironment === 'prd') {
    return <>{children}</>;
  }
  const text = environmentLabelText(current);
  return (
    <WindowInsetsContext.Provider value={insets}>
      <View
        style={[styles.frame, { backgroundColor: theme.colors.background, paddingTop: insets.top }]}
      >
        <View
          style={[styles.strip, { backgroundColor: BACKGROUND[current.appEnvironment] }]}
          accessible
          accessibilityLabel={`Ambiente ${text}`}
        >
          <Text variant="labelSmall" style={styles.text} numberOfLines={1}>
            {text}
          </Text>
        </View>
        <SafeAreaInsetsContext.Provider value={belowStrip}>
          <View style={styles.content}>{children}</View>
        </SafeAreaInsetsContext.Provider>
      </View>
    </WindowInsetsContext.Provider>
  );
};

const styles = StyleSheet.create({
  frame: {
    flex: 1,
  },
  strip: {
    height: STRIP_HEIGHT,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  content: {
    flex: 1,
  },
});
