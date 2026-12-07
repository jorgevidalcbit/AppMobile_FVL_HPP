/**
 * State of P-07 «Manejo inmediato» (HU-11): it reads the activation the service holds (leader, mark
 * «Hecho» and its time), keeps what is typed in the leader field, and saves it with «Hecho» or when
 * «Iniciar ABCDE» is pressed. A leader that does not meet the rule is shown at the field and nothing is
 * saved; a failed save keeps what was typed so it can be tried again. «Iniciar ABCDE» never waits for
 * «Hecho» or for a leader: when the text did not change it leaves without touching the database
 * (D11-07). «Loading» is not stored: it is what the hook says while the last answer was not read for
 * the current key, so no effect sets state synchronously.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  getManagementServices,
  readLeader,
  type ActivationView,
  type LeaderError,
  type ManagementServices,
  type SaveActivationResult,
} from '../../atencion';
import { MANAGEMENT_TEXTS } from './management-texts';

export type ManagementApi = ManagementServices;

export type ManagementErrorKind = 'not-found' | 'read';

export type ManagementState =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly kind: ManagementErrorKind; readonly reload: () => void }
  | {
      readonly status: 'ready';
      readonly view: ActivationView;
      // Lo que se ve en el campo del líder: lo digitado o, sin tocarlo, lo guardado.
      readonly leaderText: string;
      readonly leaderError: LeaderError | null;
      readonly saving: boolean;
      // Aviso general (falló el guardado, tope de cambios, atención cerrada); nulo si no hay.
      readonly notice: string | null;
      // Sube cada vez que hay que llevar el foco al campo del líder (texto que no cumple la regla).
      readonly focusSignal: number;
      readonly setLeaderText: (text: string) => void;
      readonly markDone: () => Promise<void>;
      readonly startAbcde: () => Promise<void>;
    };

type Loaded = {
  readonly key: string;
  readonly state:
    | { readonly status: 'ready'; readonly view: ActivationView }
    | { readonly status: 'error'; readonly kind: ManagementErrorKind };
};

export type UseManagementInput = {
  readonly attentionId: string;
  readonly userId: string | null;
  // «Iniciar ABCDE» salió bien: la ruta abre la pantalla que sigue.
  readonly onStartAbcde: () => void;
  // Pide una pasada de sincronización; se invoca después de guardar.
  readonly requestSync?: () => void;
  // Solo para pruebas.
  readonly services?: ManagementApi;
};

const noticeOf = (result: Exclude<SaveActivationResult, { readonly ok: true }>): string => {
  switch (result.error) {
    case 'ATENCION_CERRADA':
      return MANAGEMENT_TEXTS.closed;
    case 'LIMITE_DE_ACTIVACIONES':
      return MANAGEMENT_TEXTS.limitReached;
    case 'ATENCION_NO_ENCONTRADA':
      return MANAGEMENT_TEXTS.notFound;
    case 'LIDER_INVALIDO':
      return MANAGEMENT_TEXTS.saveFailed;
  }
};

export const useManagement = ({
  attentionId,
  userId,
  onStartAbcde,
  requestSync,
  services,
}: UseManagementInput): ManagementState => {
  const api = useMemo<ManagementApi>(() => services ?? getManagementServices(), [services]);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [version, setVersion] = useState(0);
  // Null mientras no se toque el campo: se muestra lo guardado.
  const [typed, setTyped] = useState<string | null>(null);
  const [leaderError, setLeaderError] = useState<LeaderError | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [focusSignal, setFocusSignal] = useState(0);
  // Una sola escritura a la vez, aunque se toque dos veces antes de que la pantalla se deshabilite.
  const busy = useRef(false);
  const key = `${attentionId}|${userId ?? ''}|${version.toString()}`;

  useEffect(() => {
    let active = true;
    api
      .loadActivation(attentionId, userId ?? '')
      .then((result) => {
        if (!active) {
          return;
        }
        setLoaded({
          key,
          state: result.ok
            ? { status: 'ready', view: result.view }
            : { status: 'error', kind: 'not-found' },
        });
      })
      // Si la base no abre, se dice que no se pudo leer y se ofrece reintentar.
      .catch(() => {
        if (active) {
          setLoaded({ key, state: { status: 'error', kind: 'read' } });
        }
      });
    return () => {
      active = false;
    };
  }, [api, attentionId, userId, key]);

  const reload = useCallback((): void => {
    setTyped(null);
    setLeaderError(null);
    setNotice(null);
    setVersion((current) => current + 1);
  }, []);

  const current = loaded !== null && loaded.key === key ? loaded.state : null;
  const readyView = current?.status === 'ready' ? current.view : null;

  const setLeaderText = useCallback((text: string): void => {
    setTyped(text);
    setLeaderError(null);
    setNotice(null);
  }, []);

  // Guarda lo digitado; devuelve si quedó bien (nada que guardar también es bien).
  const save = useCallback(
    async (markDone: boolean): Promise<boolean> => {
      if (readyView === null || busy.current) {
        return false;
      }
      const text = typed ?? readyView.activation.leader ?? '';
      const reading = readLeader(text);
      if (!reading.ok) {
        setLeaderError(reading.error);
        setFocusSignal((signal) => signal + 1);
        return false;
      }
      busy.current = true;
      setSaving(true);
      setNotice(null);
      try {
        const result = await api.saveActivation(
          { attentionId, userId: userId ?? '', leader: text, markDone },
          requestSync,
        );
        if (!result.ok) {
          setNotice(noticeOf(result));
          return false;
        }
        setLoaded({
          key,
          state: {
            status: 'ready',
            view: { ...readyView, activation: result.activation, doneAt: result.doneAt },
          },
        });
        setTyped(null);
        return true;
      } catch {
        setNotice(MANAGEMENT_TEXTS.saveFailed);
        return false;
      } finally {
        busy.current = false;
        setSaving(false);
      }
    },
    [api, attentionId, key, readyView, requestSync, typed, userId],
  );

  const markDone = useCallback(async (): Promise<void> => {
    await save(true);
  }, [save]);

  const startAbcde = useCallback(async (): Promise<void> => {
    if (readyView === null || busy.current) {
      return;
    }
    // Sin cambios en el líder no se escribe nada: el ABCDE nunca espera a la base (D11-07).
    const reading = readLeader(typed ?? readyView.activation.leader ?? '');
    const unchanged = reading.ok && reading.leader === readyView.activation.leader;
    if (unchanged || !readyView.open) {
      onStartAbcde();
      return;
    }
    if (await save(false)) {
      onStartAbcde();
    }
  }, [onStartAbcde, readyView, save, typed]);

  if (current === null) {
    return { status: 'loading' };
  }
  if (current.status === 'error') {
    return { status: 'error', kind: current.kind, reload };
  }
  return {
    status: 'ready',
    view: current.view,
    leaderText: typed ?? current.view.activation.leader ?? '',
    leaderError,
    saving,
    notice,
    focusSignal,
    setLeaderText,
    markDone,
    startAbcde,
  };
};
