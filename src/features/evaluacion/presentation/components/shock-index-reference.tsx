/**
 * The reference of P-03 under the shock index (HUHPP_003): the stages of hypovolemic shock by shock
 * index (Estadio I to IV). Closed, it is a small card in the style of the shock index above it (the
 * same border, corners and type) with a thumbnail, its name and «Toque para ampliar la imagen»;
 * touching it opens the picture full screen, big, to slide over and read it (pinch zoom on iOS) and
 * «Cerrar» goes back. It only illustrates; it does not calculate or change anything. A screen
 * reader gets the same stages as text on the card and on the enlarged picture (CA-03.18).
 *
 * @author Jorge Vidal Orozco
 * @version 1.3.1
 */

import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState, type ReactElement } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { Text } from 'react-native-paper';
import { useWindowInsets } from '../../../../shared/components/environment-frame';

import { colors } from '../../../../core/theme';
import { LargeButton } from '../../../../shared/ui/large-button';
import { EVALUATION_TEXTS, SHOCK_INDEX_REFERENCE_LABEL } from '../evaluation-texts';

// Recorte del flujograma que trae HUHPP_003, 1157 × 658 px.
const SOURCE: ImageSourcePropType = require('../../../../../assets/evaluacion/indice-choque-clasificacion.png');
const ASPECT_RATIO = 1157 / 658;

const THUMBNAIL_WIDTH = 96;

// Niveles de ampliación: el nivel 1 ajusta la imagen al ancho de la pantalla (se ve completa) y cada
// nivel siguiente la agranda otro ancho de pantalla. Se abre en el 1, con la imagen completa; el 3 es casi el tamaño real
// (el texto pasa de unos 5 dp a unos 14 dp en un teléfono). Sin biblioteca de gestos, los botones +/−
// dan el mismo control en Android y en iOS.
export const ZOOM_LEVEL_MIN = 1;
export const ZOOM_LEVEL_MAX = 5;
export const ZOOM_LEVEL_DEFAULT = 1;
const ZOOM_MAX_WIDTH = 2400;

export const zoomedImageWidth = (windowWidth: number, level: number = ZOOM_LEVEL_DEFAULT): number =>
  Math.round(Math.min(windowWidth * level, ZOOM_MAX_WIDTH));

type ZoomButtonProps = {
  readonly icon: 'magnify-plus-outline' | 'magnify-minus-outline';
  readonly label: string;
  readonly disabled: boolean;
  readonly onPress: () => void;
  readonly testID: string;
};

const ZoomButton = ({ icon, label, disabled, onPress, testID }: ZoomButtonProps): ReactElement => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityLabel={label}
    accessibilityState={{ disabled }}
    style={[styles.zoomButton, disabled && styles.zoomButtonDisabled]}
    testID={testID}
  >
    <MaterialCommunityIcons
      name={icon}
      size={30}
      color={colors.authAction}
      importantForAccessibility="no"
    />
  </Pressable>
);

export type ShockIndexReferenceProps = {
  readonly testID?: string;
};

export const ShockIndexReference = ({
  testID = 'shock-index-reference',
}: ShockIndexReferenceProps): ReactElement => {
  const [zoomed, setZoomed] = useState(false);
  const [level, setLevel] = useState(ZOOM_LEVEL_DEFAULT);
  const window = useWindowDimensions();
  // El modal es una ventana propia con la barra de estado translúcida: necesita los márgenes reales.
  const insets = useWindowInsets();
  const width = zoomedImageWidth(window.width, level);
  const close = (): void => {
    setZoomed(false);
    setLevel(ZOOM_LEVEL_DEFAULT);
  };

  return (
    <View>
      <Pressable
        onPress={() => setZoomed(true)}
        accessibilityRole="button"
        accessibilityLabel={SHOCK_INDEX_REFERENCE_LABEL}
        accessibilityHint={EVALUATION_TEXTS.shockIndexZoomHint}
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}
        testID={`${testID}-open`}
      >
        <Image
          source={SOURCE}
          style={styles.thumbnail}
          resizeMode="contain"
          accessible={false}
          testID={testID}
        />
        <View style={styles.texts}>
          <Text variant="labelLarge" style={styles.label}>
            {EVALUATION_TEXTS.shockIndexReference}
          </Text>
          <Text variant="bodySmall" style={styles.hint}>
            {EVALUATION_TEXTS.shockIndexReferenceTap}
          </Text>
        </View>
        <MaterialCommunityIcons
          name="magnify-plus-outline"
          size={28}
          color={colors.authAction}
          importantForAccessibility="no"
        />
      </Pressable>
      <Modal visible={zoomed} animationType="fade" statusBarTranslucent onRequestClose={close}>
        <View
          style={[styles.modal, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}
          accessibilityViewIsModal
          testID={`${testID}-modal`}
        >
          <Text variant="titleMedium" style={styles.modalTitle} accessibilityRole="header">
            {EVALUATION_TEXTS.shockIndexReference}
          </Text>
          <View style={styles.controls}>
            <ZoomButton
              icon="magnify-minus-outline"
              label={EVALUATION_TEXTS.shockIndexZoomOut}
              disabled={level <= ZOOM_LEVEL_MIN}
              onPress={() => setLevel((l) => Math.max(ZOOM_LEVEL_MIN, l - 1))}
              testID={`${testID}-zoom-out`}
            />
            <Pressable
              onPress={() => setLevel(ZOOM_LEVEL_MIN)}
              accessibilityRole="button"
              accessibilityLabel={EVALUATION_TEXTS.shockIndexZoomFit}
              style={styles.fit}
              testID={`${testID}-zoom-fit`}
            >
              <Text variant="labelLarge" style={styles.fitText}>
                {EVALUATION_TEXTS.shockIndexZoomFit}
              </Text>
            </Pressable>
            <ZoomButton
              icon="magnify-plus-outline"
              label={EVALUATION_TEXTS.shockIndexZoomIn}
              disabled={level >= ZOOM_LEVEL_MAX}
              onPress={() => setLevel((l) => Math.min(ZOOM_LEVEL_MAX, l + 1))}
              testID={`${testID}-zoom-in`}
            />
          </View>
          <Text variant="bodySmall" style={styles.scrollHint}>
            {EVALUATION_TEXTS.shockIndexZoomScroll}
          </Text>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            testID={`${testID}-scroll-vertical`}
          >
            <ScrollView horizontal style={styles.sheet} testID={`${testID}-scroll`}>
              <Image
                source={SOURCE}
                style={{ width, height: width / ASPECT_RATIO }}
                resizeMode="contain"
                accessible
                accessibilityRole="image"
                accessibilityLabel={SHOCK_INDEX_REFERENCE_LABEL}
                testID={`${testID}-zoom`}
              />
            </ScrollView>
          </ScrollView>
          <LargeButton
            label={EVALUATION_TEXTS.shockIndexZoomClose}
            onPress={close}
            testID={`${testID}-close`}
          />
        </View>
      </Modal>
    </View>
  );
};

// La tarjeta repite el estilo del índice de choque (ShockIndexBadge) para que el formulario se vea parejo.
const styles = StyleSheet.create({
  card: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.authAction,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.surface,
  },
  pressed: {
    opacity: 0.85,
  },
  thumbnail: {
    width: THUMBNAIL_WIDTH,
    aspectRatio: ASPECT_RATIO,
    borderRadius: 8,
  },
  texts: {
    flex: 1,
    gap: 2,
  },
  label: {
    color: colors.authText,
    fontWeight: '700',
  },
  hint: {
    color: colors.authPlaceholder,
  },
  modal: {
    flex: 1,
    gap: 12,
    paddingHorizontal: 16,
    backgroundColor: colors.authBackground,
  },
  modalTitle: {
    color: colors.authAction,
    fontWeight: '700',
  },
  scrollHint: {
    color: colors.authText,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  sheet: {
    flexGrow: 0,
    backgroundColor: colors.surface,
    borderRadius: 8,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  zoomButton: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.authAction,
    backgroundColor: colors.surface,
  },
  zoomButtonDisabled: {
    opacity: 0.4,
  },
  fit: {
    flex: 1,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.authAction,
    backgroundColor: colors.surface,
  },
  fitText: {
    color: colors.authAction,
    fontWeight: '700',
  },
});
