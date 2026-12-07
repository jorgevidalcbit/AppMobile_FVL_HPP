/**
 * State of the settings of the milestone alerts (HU-12, CA-12.6): the two forms the person can turn
 * on or off, sound and vibration. A change is shown at once and saved; if saving fails it goes back
 * and says so. The preferences belong to the device, not to an attention. The screen in front of
 * the person never changes while the answer arrives, so there is no loading state to wait for.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.1
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import type { MilestoneService } from '../application/milestone-service';
import {
  DEFAULT_ALERT_PREFERENCES,
  withChannel,
  type AlertChannel,
  type AlertPreferences,
} from '../domain';
import { getAttentionServices } from '../infrastructure/attention-services';

export type AlertSettingsError = 'load' | 'save' | null;

export type AlertSettingsState = {
  readonly preferences: AlertPreferences;
  readonly error: AlertSettingsError;
  readonly toggle: (channel: AlertChannel) => void;
};

export const useAlertSettings = (
  services?: Pick<MilestoneService, 'preferences' | 'savePreferences'>,
): AlertSettingsState => {
  const [preferences, setPreferences] = useState<AlertPreferences>(DEFAULT_ALERT_PREFERENCES);
  const [error, setError] = useState<AlertSettingsError>(null);
  const current = useRef(preferences);
  const servicesRef = useRef(services);
  // Se actualiza después de pintar, antes del efecto que lee los ajustes.
  useEffect(() => {
    servicesRef.current = services;
  });

  const apply = useCallback((next: AlertPreferences): void => {
    current.current = next;
    setPreferences(next);
  }, []);

  useEffect(() => {
    let active = true;
    const service = servicesRef.current ?? getAttentionServices().milestones;
    service
      .preferences()
      .then((read) => {
        if (active) {
          apply(read);
        }
      })
      .catch(() => {
        if (active) {
          setError('load');
        }
      });
    return () => {
      active = false;
    };
  }, [apply]);

  const toggle = useCallback(
    (channel: AlertChannel): void => {
      const before = current.current;
      const next = withChannel(before, channel, !before[channel]);
      apply(next);
      setError(null);
      const service = servicesRef.current ?? getAttentionServices().milestones;
      service.savePreferences(next).catch(() => {
        // Solo se revierte si nada más cambió mientras tanto.
        if (current.current === next) {
          apply(before);
        }
        setError('save');
      });
    },
    [apply],
  );

  return { preferences, error, toggle };
};
