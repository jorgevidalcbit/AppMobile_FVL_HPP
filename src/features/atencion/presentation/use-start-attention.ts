/**
 * State of P-01 (design §3.1): the chosen level (none at the start), whether MSG-01 shows, whether a
 * save is under way and the message of a failed save. «Iniciar atención» without a level only shows
 * MSG-01 and creates nothing; with a level it starts the attention once per confirmed tap and hands
 * the new id to the screen. A failed save keeps the choice so it can be retried.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import type { StartAttentionResult } from '../application/attention-service';
import type { ComplexityLevel } from '../domain';
import { getAttentionServices } from '../infrastructure/attention-services';
import { useAttentionStore } from './attention-store';
import { saveErrorMessage } from './attention-texts';

export type StartAttentionFn = (
  input: { readonly level: unknown; readonly userId: string },
  afterSave?: () => void,
) => Promise<StartAttentionResult>;

export type UseStartAttentionInput = {
  // Usuario de la sesión; null si todavía no se conoce.
  readonly userId: string | null;
  // Se llama con el id de la atención creada.
  readonly onStarted: (attentionId: string) => void;
  // Pide una pasada de sincronización; se invoca después de guardar.
  readonly requestSync?: () => void;
  // Solo para pruebas: por defecto usa el servicio de la feature.
  readonly start?: StartAttentionFn;
};

export type StartAttentionState = {
  readonly level: ComplexityLevel | null;
  readonly showLevelError: boolean;
  // Sube cada vez que aparece MSG-01, para llevar el foco al grupo de nivel.
  readonly levelErrorCount: number;
  readonly submitting: boolean;
  readonly saveError: string | null;
  readonly selectLevel: (level: ComplexityLevel) => void;
  readonly submit: () => Promise<void>;
};

const defaultStart: StartAttentionFn = (input, afterSave) =>
  getAttentionServices().start(input, afterSave);

export const useStartAttention = ({
  userId,
  onStarted,
  requestSync,
  start = defaultStart,
}: UseStartAttentionInput): StartAttentionState => {
  const [level, setLevel] = useState<ComplexityLevel | null>(null);
  const [showLevelError, setShowLevelError] = useState(false);
  const [levelErrorCount, setLevelErrorCount] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Doble toque: la bandera se marca antes de que React vuelva a dibujar el botón.
  const inFlight = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const showRequired = useCallback((): void => {
    setShowLevelError(true);
    setLevelErrorCount((count) => count + 1);
  }, []);

  const selectLevel = useCallback((next: ComplexityLevel): void => {
    setLevel(next);
    setShowLevelError(false);
    setSaveError(null);
  }, []);

  const submit = useCallback(async (): Promise<void> => {
    if (inFlight.current) {
      return;
    }
    if (level === null) {
      showRequired();
      return;
    }
    inFlight.current = true;
    setSubmitting(true);
    setSaveError(null);
    try {
      const result = await start({ level, userId: userId ?? '' }, requestSync);
      if (result.ok) {
        // El inicio vuelve a leer su lista de atenciones abiertas.
        useAttentionStore.getState().touchList();
        onStarted(result.attentionId);
      } else {
        showRequired();
      }
    } catch (error) {
      if (mounted.current) {
        setSaveError(saveErrorMessage(error));
      }
    } finally {
      inFlight.current = false;
      if (mounted.current) {
        setSubmitting(false);
      }
    }
  }, [level, onStarted, requestSync, showRequired, start, userId]);

  return { level, showLevelError, levelErrorCount, submitting, saveError, selectLevel, submit };
};
