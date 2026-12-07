/**
 * Timeline of the protocol on P-07 (HU-12, CA-12.12): the minutes 5, 10, 15, 20 and 30 with their
 * intervention, each one marked as reached, next or pending, in words as well as by color (CA-12.14).
 * The clock is shown but never announced second by second. «Configurar avisos» opens the settings of
 * the forms of the alert. It reads the stopwatch of the header, so there is only one clock.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import type { TimelinePoint, TimelineState } from '../../domain';
import { TIMELINE_TEXTS } from '../milestone-texts';
import { useMilestoneTimeline, type UseMilestoneTimelineInput } from '../use-milestone-timeline';

const MIN_TOUCH_TARGET = 48;

export type MilestoneTimelineProps = Pick<UseMilestoneTimelineInput, 'attentionId'> & {
  // Abre los ajustes de los avisos; sin él el enlace no se muestra.
  readonly onOpenSettings?: () => void;
  // Solo para pruebas.
  readonly source?: Pick<UseMilestoneTimelineInput, 'load' | 'now'>;
};

const STATE_STYLE: Readonly<Record<TimelineState, object>> = {
  reached: { backgroundColor: colors.statusSynced },
  next: { backgroundColor: colors.statusPending, borderColor: colors.emergency, borderWidth: 2 },
  pending: { backgroundColor: colors.statusNeutral },
};

const Point = ({ point }: { readonly point: TimelinePoint }): ReactElement => {
  const stateText = TIMELINE_TEXTS.states[point.state];
  return (
    <View
      style={[styles.point, STATE_STYLE[point.state]]}
      accessible
      accessibilityLabel={TIMELINE_TEXTS.pointLabel(point.minute, point.intervention, stateText)}
      testID={`timeline-point-${point.minute}`}
    >
      <Text variant="titleSmall" style={styles.minute}>
        {TIMELINE_TEXTS.minute(point.minute)}
      </Text>
      <Text variant="bodySmall" style={styles.intervention}>
        {point.intervention}
      </Text>
      <Text variant="labelSmall" style={styles.state} testID={`timeline-state-${point.minute}`}>
        {stateText}
      </Text>
    </View>
  );
};

export const MilestoneTimeline = ({
  attentionId,
  onOpenSettings,
  source,
}: MilestoneTimelineProps): ReactElement | null => {
  const state = useMilestoneTimeline({ attentionId, ...source });
  if (state.status === 'loading') {
    return null;
  }
  return (
    <View style={styles.root} testID="milestone-timeline">
      <Text variant="titleMedium" style={styles.title} accessibilityRole="header">
        {TIMELINE_TEXTS.title}
      </Text>
      {state.status === 'empty' ? (
        <Text variant="bodyMedium" style={styles.empty} testID="timeline-empty">
          {TIMELINE_TEXTS.empty}
        </Text>
      ) : (
        <>
          <Text
            variant="bodyMedium"
            style={styles.clock}
            accessibilityLiveRegion="none"
            testID="timeline-clock"
          >
            {TIMELINE_TEXTS.elapsed(state.clock)}
          </Text>
          <View
            style={styles.points}
            accessible={false}
            accessibilityLabel={TIMELINE_TEXTS.region}
            testID="timeline-points"
          >
            {state.points.map((point) => (
              <Point key={point.minute} point={point} />
            ))}
          </View>
        </>
      )}
      {onOpenSettings ? (
        <Pressable
          onPress={onOpenSettings}
          accessibilityRole="button"
          accessibilityLabel={TIMELINE_TEXTS.settings}
          style={styles.link}
          testID="timeline-settings"
        >
          <Text variant="labelLarge" style={styles.linkText}>
            {TIMELINE_TEXTS.settings}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    gap: 8,
  },
  title: {
    color: colors.authText,
    fontWeight: '700',
  },
  clock: {
    color: colors.authText,
    fontVariant: ['tabular-nums'],
  },
  empty: {
    color: colors.authPlaceholder,
  },
  points: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  point: {
    minWidth: 96,
    flexGrow: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 8,
    gap: 2,
  },
  minute: {
    color: colors.authText,
    fontWeight: '700',
  },
  intervention: {
    color: colors.authText,
  },
  state: {
    color: colors.authText,
    fontWeight: '700',
  },
  link: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: 'center',
  },
  linkText: {
    color: colors.authAction,
    textDecorationLine: 'underline',
  },
});
