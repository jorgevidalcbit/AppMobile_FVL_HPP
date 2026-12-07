/**
 * Settings of the forms of the milestone alert (HU-12, CA-12.6): sound and vibration can each be
 * turned on or off; the notice on screen is always on and the screen says so. Each switch states
 * its name and its state in words, has a touch target of at least 48 dp and reads as a switch to a
 * screen reader (CA-12.14). It works with no attention open.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Switch, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '../../../../core/theme';
import { LargeButton } from '../../../../shared/ui/large-button';
import { StatusNotice } from '../../../../shared/ui/status-notice';
import type { AlertChannel } from '../../domain';
import { ALERT_SETTINGS_TEXTS } from '../milestone-texts';
import { useAlertSettings } from '../use-alert-settings';

const MIN_TOUCH_TARGET = 48;

export type AlertSettingsScreenProps = {
  readonly onBack: () => void;
  // Solo para pruebas.
  readonly settings?: ReturnType<typeof useAlertSettings>;
};

type Row = {
  readonly channel: AlertChannel;
  readonly name: string;
  readonly help: string;
};

const ROWS: readonly Row[] = [
  {
    channel: 'sound',
    name: ALERT_SETTINGS_TEXTS.sound,
    help: ALERT_SETTINGS_TEXTS.soundHelp,
  },
  {
    channel: 'vibration',
    name: ALERT_SETTINGS_TEXTS.vibration,
    help: ALERT_SETTINGS_TEXTS.vibrationHelp,
  },
];

export const AlertSettingsScreen = ({
  onBack,
  settings,
}: AlertSettingsScreenProps): ReactElement => {
  const insets = useSafeAreaInsets();
  const own = useAlertSettings();
  const { preferences, error, toggle } = settings ?? own;
  return (
    <View style={styles.root} testID="alert-settings-screen">
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 16 }]}
        testID="alert-settings-scroll"
      >
        <Text variant="headlineSmall" style={styles.title} accessibilityRole="header">
          {ALERT_SETTINGS_TEXTS.title}
        </Text>
        <Text variant="bodyMedium" style={styles.intro} testID="alert-settings-intro">
          {ALERT_SETTINGS_TEXTS.intro}
        </Text>
        <Text variant="titleSmall" style={styles.always} testID="alert-settings-screen-always">
          {ALERT_SETTINGS_TEXTS.screenAlways}
        </Text>
        {ROWS.map((row) => {
          const enabled = preferences[row.channel];
          return (
            <View key={row.channel} style={styles.row} testID={`alert-settings-row-${row.channel}`}>
              <View style={styles.rowText}>
                <Text variant="titleMedium" style={styles.name}>
                  {row.name}
                </Text>
                <Text variant="bodySmall" style={styles.help}>
                  {row.help}
                </Text>
                <Text
                  variant="labelMedium"
                  style={styles.state}
                  testID={`alert-state-${row.channel}`}
                >
                  {enabled ? ALERT_SETTINGS_TEXTS.stateOn : ALERT_SETTINGS_TEXTS.stateOff}
                </Text>
              </View>
              <Switch
                value={enabled}
                onValueChange={() => toggle(row.channel)}
                color={colors.authAction}
                style={styles.switch}
                accessibilityRole="switch"
                accessibilityLabel={ALERT_SETTINGS_TEXTS.switchLabel(row.name, enabled)}
                accessibilityState={{ checked: enabled }}
                testID={`alert-switch-${row.channel}`}
              />
            </View>
          );
        })}
        {Platform.OS === 'ios' ? (
          <Text variant="bodySmall" style={styles.help} testID="alert-settings-iphone">
            {ALERT_SETTINGS_TEXTS.iphoneNote}
          </Text>
        ) : null}
        {error ? (
          <View testID="alert-settings-error">
            <StatusNotice
              message={
                error === 'load' ? ALERT_SETTINGS_TEXTS.loadError : ALERT_SETTINGS_TEXTS.saveError
              }
            />
          </View>
        ) : null}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <LargeButton
          label={ALERT_SETTINGS_TEXTS.back}
          onPress={onBack}
          variant="secondary"
          testID="alert-settings-back"
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.authBackground,
  },
  content: {
    paddingHorizontal: 24,
    paddingBottom: 24,
    gap: 16,
  },
  title: {
    color: colors.authText,
    fontWeight: '700',
  },
  intro: {
    color: colors.authText,
  },
  always: {
    color: colors.authAction,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: MIN_TOUCH_TARGET,
    paddingVertical: 8,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  name: {
    color: colors.authText,
  },
  help: {
    color: colors.authPlaceholder,
  },
  state: {
    color: colors.authText,
    fontWeight: '700',
  },
  switch: {
    minWidth: MIN_TOUCH_TARGET,
    minHeight: MIN_TOUCH_TARGET,
  },
  footer: {
    paddingHorizontal: 24,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.authOutline,
    backgroundColor: colors.authBackground,
  },
});
