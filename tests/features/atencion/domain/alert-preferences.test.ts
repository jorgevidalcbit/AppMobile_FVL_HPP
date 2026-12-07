/**
 * Tests for the preferences of the forms of the milestone alert (HU-12, CA-12.6): sound and vibration
 * can each be turned off, the notice on screen is not a preference, and damaged saved values never
 * leave the app without alerts.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  ALERT_CHANNELS,
  DEFAULT_ALERT_PREFERENCES,
  parseAlertPreferences,
  serializeAlertPreferences,
  withChannel,
} from '../../../../src/features/atencion/domain';

describe('alert preferences', () => {
  it('has sound and vibration, both on by default; the screen notice is not one of them', () => {
    expect(ALERT_CHANNELS).toEqual(['sound', 'vibration']);
    expect(DEFAULT_ALERT_PREFERENCES).toEqual({ sound: true, vibration: true });
  });

  it('turns each form on or off on its own, without touching the other', () => {
    const noSound = withChannel(DEFAULT_ALERT_PREFERENCES, 'sound', false);
    expect(noSound).toEqual({ sound: false, vibration: true });
    expect(withChannel(noSound, 'vibration', false)).toEqual({ sound: false, vibration: false });
    expect(DEFAULT_ALERT_PREFERENCES).toEqual({ sound: true, vibration: true });
  });

  it('survives saving and reading back', () => {
    for (const sound of [true, false]) {
      for (const vibration of [true, false]) {
        const preferences = { sound, vibration };
        expect(parseAlertPreferences(serializeAlertPreferences(preferences))).toEqual(preferences);
      }
    }
  });

  it.each([null, '', 'no es json', '[]', 'null', '7', '{"sound":"si"}', '{"vibration":1}'])(
    'falls back to the defaults for the saved value %p',
    (raw) => {
      expect(parseAlertPreferences(raw)).toEqual(DEFAULT_ALERT_PREFERENCES);
    },
  );

  it('keeps the valid form when the other one is damaged', () => {
    expect(parseAlertPreferences('{"sound":false,"vibration":"x"}')).toEqual({
      sound: false,
      vibration: true,
    });
  });
});
