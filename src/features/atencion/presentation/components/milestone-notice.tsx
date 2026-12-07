/**
 * Notices of the stopwatch under the header (HU-12): the alert of the milestone that was reached
 * (MSG-14, «Minuto 5: diagnóstico.»), the warning, shown once, that the notifications of the phone
 * are not available (CA-12.8) and the note that the device clock was changed (CA-12.11). The alert
 * is announced to a screen reader once, with its text, as an assertive alert (CA-12.14); it does
 * not depend on sound or vibration, so it works on a silent phone (CA-12.9). The notices do not
 * block the attention: «Cerrar» dismisses each one.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import { milestoneMessage } from '../../domain';
import { MILESTONE_TEXTS } from '../milestone-texts';
import type { MilestoneAlertsState } from '../use-milestone-alerts';

const MIN_TOUCH_TARGET = 48;

type NoticeRowProps = {
  readonly text: string;
  readonly detail?: string;
  readonly onClose: () => void;
  readonly prominent?: boolean;
  readonly testID: string;
};

const NoticeRow = ({ text, detail, onClose, prominent = false, testID }: NoticeRowProps) => (
  <View style={[styles.banner, prominent && styles.prominent]} testID={testID}>
    <View style={styles.body}>
      <Text
        variant={prominent ? 'titleMedium' : 'bodyMedium'}
        style={[styles.text, prominent && styles.prominentText]}
        accessibilityRole="alert"
        accessibilityLiveRegion={prominent ? 'assertive' : 'polite'}
        testID={`${testID}-text`}
      >
        {text}
      </Text>
      {detail ? (
        <Text variant="bodySmall" style={styles.detail} testID={`${testID}-detail`}>
          {detail}
        </Text>
      ) : null}
    </View>
    <Button
      mode="text"
      compact
      onPress={onClose}
      style={styles.close}
      contentStyle={styles.closeContent}
      textColor={colors.authAction}
      accessibilityRole="button"
      accessibilityLabel={MILESTONE_TEXTS.close}
      testID={`${testID}-close`}
    >
      {MILESTONE_TEXTS.close}
    </Button>
  </View>
);

export type MilestoneNoticeProps = {
  readonly state: MilestoneAlertsState;
};

export const MilestoneNotice = ({ state }: MilestoneNoticeProps): ReactElement | null => {
  const { alert, notificationsNotice, clockNotice } = state;
  if (alert === null && !notificationsNotice && !clockNotice) {
    return null;
  }
  return (
    <View testID="milestone-notices">
      {alert ? (
        <NoticeRow
          prominent
          text={milestoneMessage(alert.milestone)}
          detail={
            alert.overdueMinutes > 0 ? MILESTONE_TEXTS.overdue(alert.overdueMinutes) : undefined
          }
          onClose={state.dismissAlert}
          testID="milestone-notice"
        />
      ) : null}
      {notificationsNotice ? (
        <NoticeRow
          text={MILESTONE_TEXTS.notificationsOff}
          onClose={state.dismissNotificationsNotice}
          testID="milestone-notifications-notice"
        />
      ) : null}
      {clockNotice ? (
        <NoticeRow
          text={MILESTONE_TEXTS.clockChanged}
          onClose={state.dismissClockNotice}
          testID="milestone-clock-notice"
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.authOutline,
  },
  prominent: {
    backgroundColor: colors.statusPending,
    borderLeftWidth: 6,
    borderLeftColor: colors.emergency,
    paddingVertical: 12,
  },
  body: {
    flex: 1,
  },
  text: {
    color: colors.authText,
  },
  prominentText: {
    color: colors.statusPendingText,
    fontWeight: '700',
  },
  detail: {
    color: colors.statusPendingText,
    marginTop: 2,
  },
  close: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: 'center',
  },
  closeContent: {
    minHeight: MIN_TOUCH_TARGET,
  },
});
