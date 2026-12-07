/**
 * Stopwatch of the attention since the HPP was confirmed. The clock changes every second on screen
 * but the screen reader does not read it: it only announces each milestone when it is reached
 * (CA-E06.6), with a sentence that appears at that moment and is not repeated. The milestone that
 * was reached is found while rendering, from the one that was followed before (no effect sets state).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.1
 */

import { useState, type ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import type { HeaderMilestone, HeaderStopwatch } from '../../domain';
import { HEADER_TEXTS } from '../header-texts';

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;

const twoDigits = (value: number): string => String(value).padStart(2, '0');

// «mm:ss», o «h:mm:ss» pasada la hora.
export const formatElapsed = (elapsedMs: number): string => {
  const total = Math.max(0, Math.floor(elapsedMs / MS_PER_SECOND));
  const seconds = total % SECONDS_PER_MINUTE;
  const totalMinutes = Math.floor(total / SECONDS_PER_MINUTE);
  const minutes = totalMinutes % MINUTES_PER_HOUR;
  const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR);
  return hours > 0
    ? `${hours}:${twoDigits(minutes)}:${twoDigits(seconds)}`
    : `${twoDigits(totalMinutes)}:${twoDigits(seconds)}`;
};

export const NextMilestoneLabel = ({
  milestone,
}: {
  readonly milestone: HeaderMilestone;
}): ReactElement => (
  <Text variant="labelMedium" style={styles.milestone} testID="header-next-milestone">
    {HEADER_TEXTS.nextMilestone(milestone.minute, milestone.label)}
  </Text>
);

export type StopwatchProps = {
  readonly stopwatch: HeaderStopwatch;
  readonly nextMilestone: HeaderMilestone | null;
  // En modo compacto el próximo hito va detrás de «Ver más», pero igual se sigue para anunciarlo.
  readonly showNextMilestone?: boolean;
};

export const Stopwatch = ({
  stopwatch,
  nextMilestone,
  showNextMilestone = true,
}: StopwatchProps): ReactElement => {
  const [followed, setFollowed] = useState<HeaderMilestone | null>(nextMilestone);
  const [reached, setReached] = useState<HeaderMilestone | null>(null);

  // Cuando el próximo hito cambia, el anterior se alcanzó: se anuncia una sola vez.
  if (followed?.minute !== nextMilestone?.minute) {
    setFollowed(nextMilestone);
    if (followed !== null) {
      setReached(followed);
    }
  }

  return (
    <View style={styles.root} testID="header-stopwatch">
      <Text
        variant="titleMedium"
        style={styles.clock}
        accessibilityLabel={HEADER_TEXTS.stopwatchLabel}
        accessibilityLiveRegion="none"
        testID="header-stopwatch-clock"
      >
        {formatElapsed(stopwatch.elapsedMs)}
      </Text>
      {showNextMilestone && nextMilestone ? <NextMilestoneLabel milestone={nextMilestone} /> : null}
      {reached ? (
        <Text
          style={styles.announcement}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          testID="header-milestone-reached"
        >
          {HEADER_TEXTS.milestoneReached(reached.label)}
        </Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    gap: 8,
  },
  clock: {
    color: colors.authText,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  milestone: {
    color: colors.authPlaceholder,
  },
  announcement: {
    color: colors.authAction,
    fontSize: 13,
    fontWeight: '700',
  },
});
