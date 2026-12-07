/**
 * Preferences of the forms of the milestone alert (HU-12, CA-12.6). The visual notice is not a
 * preference: it carries the text of MSG-14, it is what a screen reader announces and the only form
 * that works on a silent phone, so it is always on (CA-12.9, CA-12.14, D12-05). Sound and vibration
 * can each be turned off. The preferences are of the device, not of the attention.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

export const ALERT_CHANNELS = ['sound', 'vibration'] as const;

export type AlertChannel = (typeof ALERT_CHANNELS)[number];

export type AlertPreferences = Readonly<Record<AlertChannel, boolean>>;

export const DEFAULT_ALERT_PREFERENCES: AlertPreferences = { sound: true, vibration: true };

export const withChannel = (
  preferences: AlertPreferences,
  channel: AlertChannel,
  enabled: boolean,
): AlertPreferences => ({ ...preferences, [channel]: enabled });

// Lee lo guardado (texto JSON). Cualquier cosa que no sea el objeto esperado vuelve a los valores por
// omisión: unas preferencias dañadas nunca dejan la app sin avisos.
export const parseAlertPreferences = (raw: string | null): AlertPreferences => {
  if (raw === null) {
    return DEFAULT_ALERT_PREFERENCES;
  }
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) {
      return DEFAULT_ALERT_PREFERENCES;
    }
    const sound: unknown = Reflect.get(value, 'sound');
    const vibration: unknown = Reflect.get(value, 'vibration');
    return {
      sound: typeof sound === 'boolean' ? sound : DEFAULT_ALERT_PREFERENCES.sound,
      vibration: typeof vibration === 'boolean' ? vibration : DEFAULT_ALERT_PREFERENCES.vibration,
    };
  } catch {
    return DEFAULT_ALERT_PREFERENCES;
  }
};

export const serializeAlertPreferences = (preferences: AlertPreferences): string =>
  JSON.stringify({ sound: preferences.sound, vibration: preferences.vibration });
