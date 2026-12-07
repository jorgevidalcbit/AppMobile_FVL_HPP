/**
 * Schematic of the positions of the team around the patient (HU-11, CA-11.2, CA-11.8). The images of
 * the Fundación are pending (REC), so it is drawn from the data of `positions.ts`: the head above,
 * the arms and the leader at the sides, the uterus below and, in medium and high complexity, the
 * circulating nurse. Each position has a number that matches the written list below. The picture is
 * read by the screen reader with its description; the list is for the eyes, so it is not read twice.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import type { ComplexityLevel } from '../../../atencion';
import { positionLabel, positionsHeading, type PositionId } from '../management-texts';
import { positionsAltText, positionsForLevel } from '../positions';

export type PositionsDiagramProps = {
  readonly level: ComplexityLevel;
};

type MarkerProps = {
  readonly id: PositionId;
  readonly level: ComplexityLevel;
  readonly order: readonly PositionId[];
};

const Marker = ({ id, level, order }: MarkerProps): ReactElement | null => {
  const index = order.indexOf(id);
  if (index < 0) {
    return null;
  }
  return (
    <View style={styles.marker} testID={`position-marker-${id}`}>
      <View style={styles.badge}>
        <Text variant="labelLarge" style={styles.badgeText}>
          {(index + 1).toString()}
        </Text>
      </View>
      <Text variant="labelMedium" style={styles.markerText}>
        {positionLabel(id, level)}
      </Text>
    </View>
  );
};

export const PositionsDiagram = ({ level }: PositionsDiagramProps): ReactElement => {
  const order = positionsForLevel(level);
  return (
    <View style={styles.root} testID="positions-diagram">
      <Text variant="titleMedium" style={styles.heading} accessibilityRole="header">
        {positionsHeading(level)}
      </Text>
      <View
        style={styles.picture}
        accessible
        accessibilityRole="image"
        accessibilityLabel={positionsAltText(level)}
        testID="positions-picture"
      >
        <View style={styles.row}>
          <View style={styles.cell} />
          <View style={styles.cell}>
            <Marker id="HEAD" level={level} order={order} />
          </View>
          <View style={styles.cell} />
        </View>
        <View style={styles.row}>
          <View style={styles.cell}>
            <Marker id="ARMS" level={level} order={order} />
          </View>
          <View style={styles.cell}>
            <View style={styles.patient}>
              <Text variant="labelLarge" style={styles.patientText}>
                Paciente
              </Text>
            </View>
          </View>
          <View style={styles.cell}>
            <Marker id="LEADER" level={level} order={order} />
          </View>
        </View>
        <View style={styles.row}>
          <View style={styles.cell} />
          <View style={styles.cell}>
            <Marker id="UTERUS" level={level} order={order} />
          </View>
          <View style={styles.cell}>
            <Marker id="CIRCULATING" level={level} order={order} />
          </View>
        </View>
      </View>
      <View
        style={styles.list}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        testID="positions-list"
      >
        {order.map((id, index) => (
          <Text key={id} variant="bodyLarge" style={styles.listItem} testID={`position-item-${id}`}>
            {`${(index + 1).toString()}. ${positionLabel(id, level)}`}
          </Text>
        ))}
      </View>
    </View>
  );
};

const BADGE_SIZE = 28;

const styles = StyleSheet.create({
  root: {
    gap: 12,
  },
  heading: {
    color: colors.authText,
    fontWeight: '700',
  },
  picture: {
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.authPlaceholder,
    backgroundColor: colors.surface,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 64,
  },
  marker: {
    alignItems: 'center',
    gap: 4,
  },
  badge: {
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    borderRadius: BADGE_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.authAction,
  },
  badgeText: {
    color: colors.surface,
    fontWeight: '700',
  },
  markerText: {
    color: colors.authText,
    textAlign: 'center',
  },
  patient: {
    paddingHorizontal: 12,
    paddingVertical: 20,
    borderRadius: 40,
    borderWidth: 2,
    borderColor: colors.authAction,
    backgroundColor: colors.authBackground,
  },
  patientText: {
    color: colors.authAction,
    fontWeight: '600',
  },
  list: {
    gap: 4,
  },
  listItem: {
    color: colors.authText,
  },
});
