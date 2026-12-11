/**
 * The reference of P-03 under the shock index (HUHPP_003): the stages of hypovolemic shock by shock
 * index (Estadio I to IV). Closed, it is a small card in the style of the shock index above it (the
 * same border, corners and type) with a thumbnail, its name and «Toque para ampliar la imagen»;
 * touching it opens the picture full screen, big, to slide over and read it (pinch zoom on iOS) and
 * «Cerrar» goes back. It only illustrates; it does not calculate or change anything. A screen
 * reader gets the same stages as text on the card and on the enlarged picture (CA-03.18).
 *
 * @author Jorge Vidal Orozco
 * @version 1.2.0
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '../../../../core/theme';
import { LargeButton } from '../../../../shared/ui/large-button';
import { EVALUATION_TEXTS, SHOCK_INDEX_REFERENCE_LABEL } from '../evaluation-texts';

// Recorte del flujograma que trae HUHPP_003, 1157 × 658 px.
const SOURCE: ImageSourcePropType = require('../../../../../assets/evaluacion/indice-choque-clasificacion.png');
const ASPECT_RATIO = 1157 / 658;

const THUMBNAIL_WIDTH = 96;

// Ancho de la imagen ampliada: unas tres veces el de la pantalla, casi el tamaño real de la imagen
// (el texto pasa de unos 5 dp a unos 14 dp en un teléfono), con un piso para pantallas angostas y un
// techo cerca de ese tamaño para que no se vea más borrosa en una tableta.
const ZOOM_FACTOR = 3;
const ZOOM_MIN_WIDTH = 1000;
const ZOOM_MAX_WIDTH = 1400;

export const zoomedImageWidth = (windowWidth: number): number =>
  Math.round(Math.min(Math.max(windowWidth * ZOOM_FACTOR, ZOOM_MIN_WIDTH), ZOOM_MAX_WIDTH));

export type ShockIndexReferenceProps = {
  readonly testID?: string;
};

export const ShockIndexReference = ({
  testID = 'shock-index-reference',
}: ShockIndexReferenceProps): ReactElement => {
  const [zoomed, setZoomed] = useState(false);
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const width = zoomedImageWidth(window.width);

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
      <Modal
        visible={zoomed}
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setZoomed(false)}
      >
        <View
          style={[styles.modal, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}
          accessibilityViewIsModal
          testID={`${testID}-modal`}
        >
          <Text variant="titleMedium" style={styles.modalTitle} accessibilityRole="header">
            {EVALUATION_TEXTS.shockIndexReference}
          </Text>
          <Text variant="bodyMedium" style={styles.scrollHint}>
            {EVALUATION_TEXTS.shockIndexZoomScroll}
          </Text>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            minimumZoomScale={1}
            maximumZoomScale={3}
            testID={`${testID}-scroll-vertical`}
          >
            <ScrollView horizontal testID={`${testID}-scroll`}>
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
            onPress={() => setZoomed(false)}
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
    paddingHorizontal: 24,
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
});
