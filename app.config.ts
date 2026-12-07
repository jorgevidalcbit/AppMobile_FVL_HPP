/**
 * Expo configuration. Everything that changes per app comes from
 * src/core/theme/brand.ts; the deep-link scheme reuses the reverse-domain
 * bundle id, never a generic one like myapp://.
 *
 * @author Juan David Romero
 * @version 1.0.0
 */

import type { ConfigContext, ExpoConfig } from 'expo/config';

import { brand } from './src/core/theme/brand.ts';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: brand.appName,
  slug: brand.slug,
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  scheme: brand.bundleId,
  ios: {
    supportsTablet: true,
    bundleIdentifier: brand.bundleId,
  },
  android: {
    package: brand.bundleId,
    adaptiveIcon: {
      backgroundColor: brand.androidIconBackground,
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    // Avisos de hitos del cronómetro (HU-12): notificaciones locales y vibración.
    permissions: ['android.permission.POST_NOTIFICATIONS', 'android.permission.VIBRATE'],
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    // Avisos de hitos del cronómetro (HU-12): notificaciones locales con su sonido (CA-12.7).
    ['expo-notifications', { sounds: ['./assets/sounds/milestone.wav'] }],
    'expo-audio',
    // Cifra la base local (SQLCipher); sin esto la app se niega a abrirla en lugar de guardar en claro.
    ['expo-sqlite', { useSQLCipher: true }],
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        imageWidth: 200,
        resizeMode: 'contain',
        backgroundColor: brand.splashBackground,
      },
    ],
  ],
});
