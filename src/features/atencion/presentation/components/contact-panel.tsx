/**
 * The contact notice with the Hospital Padrino on P-05 and P-07 (HU-13). While no contact settled it,
 * it is prominent: the notices of the rules in a critical alert (announced as an alert, CA-13.11) and
 * a large «Hecho» button. After «Hecho» it stops being prominent, says at what hour the contact was
 * registered as text (CA-13.5, CA-13.11) and offers «Registrar otro contacto». It never blocks the
 * attention (V-45). The notices are the engine's; the panel copies none of their text. A closed
 * attention shows it read-only.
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
import { formatVisitClock, type ContactScreen } from '../../domain';
import type { ContactServices } from '../../infrastructure/attention-services';
import { CONTACT_TEXTS } from '../contact-texts';
import { useContactPanel } from '../use-contact-panel';

export type ContactPanelProps = {
  readonly attentionId: string;
  readonly userId: string;
  readonly screen: ContactScreen;
  readonly services: ContactServices;
  readonly requestSync?: () => void;
  readonly refreshKey?: string;
  // Identificador de pruebas de la raíz del panel.
  readonly testID?: string;
};

export const ContactPanel = ({
  attentionId,
  userId,
  screen,
  services,
  requestSync,
  refreshKey,
  testID = 'contact-panel',
}: ContactPanelProps): ReactElement | null => {
  const { state, register } = useContactPanel({
    attentionId,
    userId,
    screen,
    services,
    requestSync,
    refreshKey,
  });
  if (state.status === 'hidden') {
    return null;
  }
  const { prompt, saving, error } = state;
  const last = prompt.contacts.at(-1);
  const settled = prompt.settled;
  return (
    <View
      style={[styles.panel, settled ? styles.settled : styles.prominent]}
      accessibilityLabel={CONTACT_TEXTS.region}
      testID={testID}
    >
      <View
        accessible
        accessibilityRole="alert"
        accessibilityLiveRegion={settled ? 'none' : 'polite'}
        style={styles.notices}
        testID={`${testID}-notices`}
      >
        <MaterialCommunityIcons
          name="phone-in-talk-outline"
          size={26}
          color={settled ? colors.authPlaceholder : colors.statusErrorText}
          importantForAccessibility="no"
        />
        <View style={styles.texts}>
          {prompt.notices.map((notice) => (
            <Text
              key={notice.id}
              variant={settled ? 'bodyMedium' : 'titleMedium'}
              style={settled ? styles.settledText : styles.prominentText}
              testID={`${testID}-${notice.id}`}
            >
              {notice.text}
            </Text>
          ))}
        </View>
      </View>
      {last === undefined ? null : (
        <Text variant="bodyLarge" style={styles.doneAt} testID={`${testID}-done-at`}>
          {CONTACT_TEXTS.doneAt(
            formatVisitClock(last.occurredAt, last.offsetMin),
            prompt.contacts.length,
          )}
        </Text>
      )}
      {error === null ? null : (
        <Text
          variant="bodyMedium"
          style={styles.error}
          accessibilityRole="alert"
          testID={`${testID}-error`}
        >
          {error}
        </Text>
      )}
      {prompt.open ? (
        <LargeButton
          label={settled ? CONTACT_TEXTS.another : CONTACT_TEXTS.done}
          onPress={() => {
            void register();
          }}
          variant={settled ? 'secondary' : 'primary'}
          disabled={saving}
          accessibilityHint={settled ? CONTACT_TEXTS.anotherHint : CONTACT_TEXTS.doneHint}
          testID={`${testID}-done`}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  panel: {
    gap: 12,
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.authBackground,
  },
  prominent: {
    borderWidth: 2,
    borderColor: colors.statusErrorText,
  },
  settled: {
    borderWidth: 1,
    borderColor: colors.authOutline,
  },
  notices: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  texts: {
    flex: 1,
    gap: 6,
  },
  prominentText: {
    color: colors.statusErrorText,
    fontWeight: '700',
  },
  settledText: {
    color: colors.authText,
  },
  doneAt: {
    color: colors.authText,
    fontWeight: '600',
  },
  error: {
    color: colors.statusErrorText,
  },
});
