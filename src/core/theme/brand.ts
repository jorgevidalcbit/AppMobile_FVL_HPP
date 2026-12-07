/**
 * Identity of this app: together with colors.ts, brand-assets.ts, the assets/
 * images and the .env, it is the only thing that changes when the template is
 * cloned for another FVL app. It has no React Native imports so app.config.ts can read it.
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

export const brand = {
  appName: 'HPP',
  // Título de la pantalla inicial y del menú principal.
  title: 'App HPP',
  slug: 'fvl-hpp',
  // PROVISIONAL: lo confirma FVL antes del primer build para tiendas. Cambiarlo después de publicar invalida instalaciones y llaves del keychain.
  bundleId: 'co.fvl.hpp',
  tagline: 'Tu cuenta, en un solo lugar y de forma segura.',
  // Nombre de MaterialCommunityIcons (@expo/vector-icons) que se muestra en la cabecera del login.
  headerIcon: 'heart-pulse',
  // Etapa que acompaña la versión en el login ("Versión x.y.z (Beta)"); la versión sale de app.config.ts.
  releaseStage: 'Beta',
  // Colores nativos que se pintan antes de cargar JavaScript (ícono adaptativo de Android y splash).
  androidIconBackground: '#E6F4FE',
  // PENDIENTE: igual al fondo claro de la pantalla inicial del Figma (colors.authBackground).
  splashBackground: '#F8F9FA',
  // PENDIENTE de confirmar con el diseño y FVL: tiempo mínimo visible de la pantalla inicial.
  splashMinDurationMs: 1500,
} as const;
