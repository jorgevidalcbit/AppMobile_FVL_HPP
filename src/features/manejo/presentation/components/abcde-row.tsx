/**
 * One element of P-08 (HU-14): its title, the text of the protocol (the dose, CA-14.4), what was
 * registered with its hour as text (CA-14.16) and its buttons. A step is done once; a medicine can be
 * registered again as another dose; the misoprostol asks for the route with two buttons (CA-14.6). A
 * registration can be corrected: it asks for a second press and then the registration is voided, never
 * erased (CA-14.13). The state is said with text and hour, not only with color or an icon.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import { LargeButton } from '../../../../shared/ui/large-button';
import {
  formatVisitClock,
  MISOPROSTOL_ROUTES,
  type AbcdeItemView,
  type AbcdeMarkView,
  type MisoprostolRoute,
  type TreatmentItem,
} from '../../../atencion';
import {
  ABCDE_TEXTS,
  confirmVoidText,
  correctHint,
  doseMarkText,
  itemDetail,
  itemTitle,
  markHint,
  ROUTE_LABELS,
  stepMarkText,
  type ItemContext,
} from '../abcde-texts';
import { OxygenImage } from './oxygen-image';

const MEDICINE_ITEMS: readonly TreatmentItem[] = [
  'OXYTOCIN',
  'METHYLERGONOVINE',
  'MISOPROSTOL',
  'TRANEXAMIC_ACID',
];

export type AbcdeRowProps = {
  readonly entry: AbcdeItemView;
  readonly context: ItemContext;
  // La atención está cerrada o no admite cambios: solo se consulta.
  readonly readOnly: boolean;
  readonly saving: boolean;
  readonly pendingVoid: string | null;
  readonly onMark: (item: TreatmentItem, route?: MisoprostolRoute) => void;
  readonly onAskVoid: (eventId: string) => void;
  readonly onCancelVoid: () => void;
  readonly onConfirmVoid: () => void;
};

const markText = (item: TreatmentItem, mark: AbcdeMarkView): string => {
  const clock = formatVisitClock(mark.occurredAt, mark.offsetMin);
  return MEDICINE_ITEMS.includes(item)
    ? doseMarkText(mark.ordinal, mark.route, clock)
    : stepMarkText(clock);
};

export const AbcdeRow = ({
  entry,
  context,
  readOnly,
  saving,
  pendingVoid,
  onMark,
  onAskVoid,
  onCancelVoid,
  onConfirmVoid,
}: AbcdeRowProps): ReactElement => {
  const { item, marks } = entry;
  const title = itemTitle(item);
  const detail = itemDetail(item, context);
  const medicine = MEDICINE_ITEMS.includes(item);
  const done = marks.length > 0;
  return (
    <View style={styles.row} testID={`abcde-row-${item}`}>
      <Text variant="titleMedium" style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      {detail === null ? null : (
        <Text variant="bodyLarge" style={styles.detail} testID={`abcde-detail-${item}`}>
          {detail}
        </Text>
      )}
      {item === 'VENTILATION' ? <OxygenImage testID="abcde-oxygen-image" /> : null}
      {marks.map((mark, index) => {
        const clock = formatVisitClock(mark.occurredAt, mark.offsetMin);
        const text = markText(item, mark);
        return (
          <View
            key={mark.eventId}
            style={styles.mark}
            testID={`abcde-mark-row-${item}-${index.toString()}`}
          >
            <View style={styles.markLine}>
              <MaterialCommunityIcons
                name="check-circle-outline"
                size={26}
                color={colors.statusSyncedText}
                importantForAccessibility="no"
              />
              <Text
                variant="titleSmall"
                style={styles.markText}
                accessibilityLiveRegion="polite"
                testID={`abcde-marked-${item}-${index.toString()}`}
              >
                {text}
              </Text>
            </View>
            {readOnly ? null : pendingVoid === mark.eventId ? (
              <View style={styles.confirm} testID={`abcde-void-confirm-${item}`}>
                <Text variant="bodyMedium" style={styles.detail}>
                  {confirmVoidText(clock)}
                </Text>
                <LargeButton
                  label={ABCDE_TEXTS.confirmVoid}
                  onPress={onConfirmVoid}
                  disabled={saving}
                  testID={`abcde-void-yes-${item}`}
                />
                <LargeButton
                  label={ABCDE_TEXTS.keepMark}
                  onPress={onCancelVoid}
                  disabled={saving}
                  variant="secondary"
                  testID={`abcde-void-no-${item}`}
                />
              </View>
            ) : (
              <LargeButton
                label={ABCDE_TEXTS.correct}
                onPress={() => {
                  onAskVoid(mark.eventId);
                }}
                disabled={saving}
                variant="secondary"
                accessibilityHint={correctHint(title, clock)}
                testID={`abcde-correct-${item}-${index.toString()}`}
              />
            )}
          </View>
        );
      })}
      {readOnly ? null : item === 'MISOPROSTOL' ? (
        <View style={styles.routes} testID="abcde-routes-MISOPROSTOL">
          <Text variant="bodyMedium" style={styles.detail}>
            {ABCDE_TEXTS.chooseRoute}
          </Text>
          {MISOPROSTOL_ROUTES.map((route) => (
            <LargeButton
              key={route}
              label={ROUTE_LABELS[route]}
              onPress={() => {
                onMark(item, route);
              }}
              disabled={saving}
              variant={done ? 'secondary' : 'primary'}
              accessibilityHint={`${markHint(title)} Vía ${ROUTE_LABELS[route].toLowerCase()}.`}
              testID={`abcde-mark-MISOPROSTOL-${route}`}
            />
          ))}
        </View>
      ) : medicine || !done ? (
        <LargeButton
          label={done ? ABCDE_TEXTS.anotherDose : ABCDE_TEXTS.done}
          onPress={() => {
            onMark(item);
          }}
          disabled={saving}
          variant={done ? 'secondary' : 'primary'}
          accessibilityHint={markHint(title)}
          testID={`abcde-mark-${item}`}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    gap: 12,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.authOutline,
  },
  title: {
    color: colors.authAction,
    fontWeight: '700',
  },
  detail: {
    color: colors.authText,
  },
  mark: {
    gap: 8,
  },
  markLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  markText: {
    flex: 1,
    color: colors.statusSyncedText,
    fontWeight: '700',
  },
  confirm: {
    gap: 8,
  },
  routes: {
    gap: 8,
  },
});
