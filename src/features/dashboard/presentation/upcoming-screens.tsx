/**
 * Guide and information tabs. Their content is not defined yet, so both say
 * "Próximamente"; the information tab holds the logout for now and, since HU-12, the link to the settings of the
 * milestone alerts of the stopwatch.
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

import Constants from 'expo-constants';
import { router } from 'expo-router';
import type { ReactElement, ReactNode } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { brand, colors } from '../../../core/theme';
import { Notice } from '../../../shared/components/notice';
import { getRulesEngineVersions } from '../../atencion';
import { useLogout } from '../../authentication';
import { UPCOMING_MESSAGE } from './home-screen';

// Cerrar sesión borra la base local: lo que no llegó al servidor se pierde.
const confirmPendingSync = (pendingItems: number): Promise<boolean> =>
  new Promise((resolve) =>
    Alert.alert(
      'Hay cambios sin sincronizar',
      `Tienes ${pendingItems} cambios que aún no llegan al servidor. Si cierras sesión se perderán.`,
      [
        { text: 'Cancelar', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Cerrar sesión', style: 'destructive', onPress: () => resolve(true) },
      ],
    ),
  );

const UpcomingScreen = ({
  title,
  children,
}: {
  readonly title: string;
  readonly children?: ReactNode;
}): ReactElement => {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.root, { paddingTop: insets.top + 24 }]}>
      <View style={styles.body}>
        <Text variant="headlineSmall" style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        <Text variant="bodyLarge" style={styles.upcoming}>
          {UPCOMING_MESSAGE}
        </Text>
      </View>
      {children}
    </View>
  );
};

export const GuideScreen = (): ReactElement => <UpcomingScreen title="Guía" />;

export const InformationScreen = (): ReactElement => {
  const { logout, errorMessage, isSigningOut } = useLogout(confirmPendingSync);
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';
  const { motorVersion, rulesVersion } = getRulesEngineVersions();

  return (
    <UpcomingScreen title="Información">
      <View
        style={styles.versionsCard}
        accessibilityRole="summary"
        testID="information-versions"
      >
        <Text variant="titleSmall" style={styles.versionsTitle} accessibilityRole="header">
          Versiones del sistema
        </Text>
        <View style={styles.versionRow}>
          <Text variant="bodyMedium" style={styles.versionLabel}>
            Aplicación ({brand.appName})
          </Text>
          <Text variant="bodyMedium" style={styles.versionValue} testID="information-app-version">
            {appVersion}
          </Text>
        </View>
        <View style={styles.versionRow}>
          <Text variant="bodyMedium" style={styles.versionLabel}>
            Motor de reglas
          </Text>
          <Text variant="bodyMedium" style={styles.versionValue} testID="information-motor-version">
            {motorVersion}
          </Text>
        </View>
        <View style={styles.versionRow}>
          <Text variant="bodyMedium" style={styles.versionLabel}>
            Reglas clínicas
          </Text>
          <Text variant="bodyMedium" style={styles.versionValue} testID="information-rules-version">
            {rulesVersion}
          </Text>
        </View>
      </View>
      {/* Provisional: el diseño no ubica "Cerrar sesión"; vive aquí hasta que se defina. */}
      <View style={styles.actions}>
        {errorMessage ? <Notice message={errorMessage} inline /> : null}
        <Button
          mode="outlined"
          onPress={() => router.push('/atencion/avisos')}
          textColor={colors.authAction}
          style={styles.button}
          contentStyle={styles.buttonContent}
          accessibilityRole="button"
          accessibilityLabel="Avisos del cronómetro"
          testID="information-alert-settings"
        >
          Avisos del cronómetro
        </Button>
        <Button
          mode="outlined"
          onPress={() => void logout()}
          loading={isSigningOut}
          disabled={isSigningOut}
          textColor={colors.authAction}
          style={styles.button}
          contentStyle={styles.buttonContent}
          accessibilityRole="button"
          accessibilityLabel="Cerrar sesión"
        >
          Cerrar sesión
        </Button>
      </View>
    </UpcomingScreen>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.authBackground,
    paddingHorizontal: 24,
    paddingBottom: 24,
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  title: {
    color: colors.authAction,
    fontWeight: '700',
    textAlign: 'center',
  },
  upcoming: {
    color: colors.authPlaceholder,
    textAlign: 'center',
  },
  actions: {
    gap: 12,
  },
  versionsCard: {
    backgroundColor: colors.surface,
    borderColor: colors.authOutline,
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    gap: 8,
  },
  versionsTitle: {
    color: colors.authAction,
    fontWeight: '700',
    marginBottom: 4,
  },
  versionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  versionLabel: {
    color: colors.authPlaceholder,
    flexShrink: 1,
  },
  versionValue: {
    color: colors.authText,
    fontWeight: '600',
    textAlign: 'right',
  },
  button: {
    borderRadius: 26,
    borderColor: colors.authAction,
  },
  buttonContent: {
    minHeight: 48,
  },
});
