/**
 * Home tab of the main menu: emergency button and new patient. Neither has a
 * destination screen yet, so both show a brief "Próximamente" notice instead
 * of navigating. The session and outbox notices stay below them.
 *
 * @author Juan David Romero
 * @version 1.0.0
 */

import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useState, type ReactElement } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Snackbar, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { brand, colors } from '../../../core/theme';
import { ReauthBanner } from '../../authentication';
import { OutboxStatusPanel } from '../../offline';

export const UPCOMING_MESSAGE = 'Próximamente';
const NOTICE_DURATION_MS = 2000;

const EmergencyButton = ({ onPress }: { readonly onPress: () => void }): ReactElement => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel="Botón de emergencia"
    accessibilityHint="Solicita ayuda de emergencia"
    style={({ pressed }) => [styles.emergencyPressable, pressed && styles.emergencyPressed]}
  >
    <LinearGradient
      colors={[colors.emergencyRing, colors.emergencyRingDark]}
      start={{ x: 0.2, y: 0 }}
      end={{ x: 0.8, y: 1 }}
      style={styles.emergencyRing}
    >
      <LinearGradient
        colors={[colors.emergency, colors.emergencyDark]}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={styles.emergencyCore}
      >
        <MaterialCommunityIcons
          name="plus-outline"
          size={EMERGENCY_SIZE * 0.42}
          color={colors.authOnAction}
        />
      </LinearGradient>
    </LinearGradient>
  </Pressable>
);

export const HomeScreen = (): ReactElement => {
  const insets = useSafeAreaInsets();
  const [isNoticeVisible, setNoticeVisible] = useState(false);
  const showUpcoming = useCallback((): void => setNoticeVisible(true), []);
  const hideUpcoming = useCallback((): void => setNoticeVisible(false), []);

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingTop: insets.top + 24 }]}
        bounces={false}
      >
        <Text style={styles.title} accessibilityRole="header">
          {brand.title}
        </Text>

        <View style={styles.emergency}>
          <Text style={styles.question}>¿Necesita ayuda de emergencia?</Text>
          <Text style={styles.hint}>Solo oprime el botón rojo</Text>
          <EmergencyButton onPress={showUpcoming} />
        </View>

        <View style={styles.banners}>
          <ReauthBanner />
          <OutboxStatusPanel />
        </View>

        <Button
          mode="contained"
          onPress={showUpcoming}
          icon={({ size, color }) => (
            <MaterialCommunityIcons name="plus-circle-outline" size={size} color={color} />
          )}
          buttonColor={colors.authAction}
          textColor={colors.authOnAction}
          style={styles.button}
          contentStyle={styles.buttonContent}
          labelStyle={styles.buttonLabel}
          accessibilityRole="button"
          accessibilityLabel="Nuevo paciente"
        >
          Nuevo paciente
        </Button>
      </ScrollView>
      <Snackbar
        visible={isNoticeVisible}
        onDismiss={hideUpcoming}
        duration={NOTICE_DURATION_MS}
        style={styles.snackbar}
      >
        {UPCOMING_MESSAGE}
      </Snackbar>
    </View>
  );
};

const EMERGENCY_SIZE = 172;
const EMERGENCY_RING = 8;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.authBackground,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingBottom: 16,
    gap: 16,
  },
  title: {
    color: colors.authAction,
    fontSize: 32,
    lineHeight: 40,
    fontWeight: '700',
    textAlign: 'center',
  },
  emergency: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 24,
  },
  question: {
    color: colors.authText,
    fontSize: 22,
    lineHeight: 30,
    fontWeight: '700',
    textAlign: 'center',
  },
  hint: {
    color: colors.authPlaceholder,
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 16,
  },
  emergencyPressable: {
    borderRadius: EMERGENCY_SIZE / 2,
  },
  emergencyPressed: {
    opacity: 0.85,
  },
  emergencyRing: {
    width: EMERGENCY_SIZE,
    height: EMERGENCY_SIZE,
    borderRadius: EMERGENCY_SIZE / 2,
    padding: EMERGENCY_RING,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
  },
  emergencyCore: {
    flex: 1,
    borderRadius: (EMERGENCY_SIZE - EMERGENCY_RING * 2) / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  banners: {
    gap: 12,
  },
  button: {
    borderRadius: 26,
  },
  buttonContent: {
    minHeight: 48,
    flexDirection: 'row-reverse',
  },
  buttonLabel: {
    fontSize: 15,
    fontWeight: '500',
    letterSpacing: 0,
  },
  snackbar: {
    backgroundColor: colors.authText,
  },
});
