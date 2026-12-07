/**
 * Runs the milestone alerts of the stopwatch for one attention (HU-12). While the attention is open
 * and the stopwatch runs, it starts the local notifications once, then asks the service every second
 * which milestone is due. The one that is due is shown (and, if it is «live», it vibrates and plays
 * its sound according to the preferences); the ones delivered before are never shown again, not even
 * after a restart. When the attention is closed the notifications are cancelled (CA-12.13). The
 * screen reader hears each alert once, with its text, never the seconds (CA-12.14).
 *
 * The service and the effects are injectable, so the hook is tested without notifications or sound.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.1
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import type { MilestoneService } from '../application/milestone-service';
import { dueInstantOf, MS_PER_MINUTE, type AlertPreferences, type Milestone } from '../domain';
import { getAttentionServices } from '../infrastructure/attention-services';
import { createAlertEffects, type AlertEffects } from '../infrastructure/expo-alert-effects';

const TICK_MS = 1000;

export type ShownAlert = {
  readonly milestone: Milestone;
  // Minutos que lleva vencido cuando se muestra tarde (la app estaba cerrada o en segundo plano); 0 si es en vivo.
  readonly overdueMinutes: number;
};

export type UseMilestoneAlertsInput = {
  readonly attentionId: string;
  // Instante de la confirmación (inicio del cronómetro); nulo si la HPP no está confirmada.
  readonly startedAt: number | null;
  readonly closed: boolean;
  readonly services?: Pick<MilestoneService, 'start' | 'check' | 'stop'>;
  readonly effects?: AlertEffects;
  readonly now?: () => number;
};

export type MilestoneAlertsState = {
  readonly alert: ShownAlert | null;
  readonly notificationsNotice: boolean;
  readonly clockNotice: boolean;
  readonly dismissAlert: () => void;
  readonly dismissNotificationsNotice: () => void;
  readonly dismissClockNotice: () => void;
};

let sharedEffects: AlertEffects | null = null;
const defaultEffects = (): AlertEffects => {
  sharedEffects ??= createAlertEffects();
  return sharedEffects;
};

const react = (preferences: AlertPreferences, effects: AlertEffects): void => {
  if (preferences.vibration) {
    effects.vibrate();
  }
  if (preferences.sound) {
    void effects.playSound();
  }
};

export const useMilestoneAlerts = ({
  attentionId,
  startedAt,
  closed,
  services,
  effects,
  now = Date.now,
}: UseMilestoneAlertsInput): MilestoneAlertsState => {
  const [alert, setAlert] = useState<ShownAlert | null>(null);
  const [notificationsNotice, setNotificationsNotice] = useState(false);
  const [clockNotice, setClockNotice] = useState(false);
  // Los servicios y los efectos se piden al usarse, no al montar: abrir la pantalla no abre la base.
  const servicesRef = useRef(services);
  const effectsRef = useRef(effects);
  const nowRef = useRef(now);
  // Se actualizan después de pintar (no durante el render) y antes del efecto del cronómetro, que se declara abajo.
  useEffect(() => {
    servicesRef.current = services;
    effectsRef.current = effects;
    nowRef.current = now;
  });

  useEffect(() => {
    const service = servicesRef.current ?? getAttentionServices().milestones;
    if (closed) {
      void service.stop(attentionId).catch(() => undefined);
      return undefined;
    }
    if (startedAt === null) {
      return undefined;
    }
    let active = true;
    let busy = false;
    let timer: ReturnType<typeof setInterval> | null = null;

    const tick = async (): Promise<void> => {
      if (busy || !active) {
        return;
      }
      busy = true;
      try {
        const result = await service.check(attentionId, startedAt);
        if (!active) {
          return;
        }
        if (result.clockChange !== null) {
          setClockNotice(true);
        }
        if (result.alert !== null) {
          const { milestone, live } = result.alert;
          const overdueMs = nowRef.current() - dueInstantOf(startedAt, milestone.minute);
          setAlert({
            milestone,
            overdueMinutes: live ? 0 : Math.floor(Math.max(0, overdueMs) / MS_PER_MINUTE),
          });
          if (live) {
            react(result.preferences, effectsRef.current ?? defaultEffects());
          }
        }
      } catch {
        // Un fallo al leer la base no detiene la atención: se vuelve a intentar en el siguiente segundo.
      } finally {
        busy = false;
      }
    };

    void service
      .start(attentionId, startedAt)
      .then(async (result) => {
        if (active && result.showNotificationsNotice) {
          setNotificationsNotice(true);
        }
        await tick();
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) {
          timer = setInterval(() => void tick(), TICK_MS);
        }
      });

    return () => {
      active = false;
      if (timer !== null) {
        clearInterval(timer);
      }
    };
  }, [attentionId, startedAt, closed]);

  return {
    alert,
    notificationsNotice,
    clockNotice,
    dismissAlert: useCallback(() => setAlert(null), []),
    dismissNotificationsNotice: useCallback(() => setNotificationsNotice(false), []),
    dismissClockNotice: useCallback(() => setClockNotice(false), []),
  };
};
