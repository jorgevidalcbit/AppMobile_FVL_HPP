/**
 * State of P-08 «ABCDE» (HU-14): it reads what the service holds (what is done and when, the notices of
 * the rules, whether the uterine massage is offered), registers each «Hecho» and each correction, and
 * reads again after every write. A correction asks for a second press first, so a wrong tap does not
 * remove a dose (CA-14.13). While a tranexamic acid dose waits for its reminder (MSG-17) it reads again
 * every few seconds, so the notice appears by itself on time (CA-14.7). A failed read after the first one
 * keeps what is on the screen. Nothing here blocks «Continuar» (CA-14.8). «Loading» is not stored: it is
 * what the hook says while the last answer was not read for the current key.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  getAbcdeServices,
  type AbcdeServices,
  type AbcdeView,
  type MisoprostolRoute,
  type TreatmentItem,
} from '../../atencion';
import { ABCDE_TEXTS, writeErrorText } from './abcde-texts';

export type AbcdeApi = AbcdeServices;

// Cada cuánto se vuelve a leer mientras falta el recordatorio de ácido tranexámico.
export const REMINDER_POLL_MS = 5_000;

export type AbcdeErrorKind = 'not-found' | 'read' | 'rules';

export type AbcdeState =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly kind: AbcdeErrorKind; readonly reload: () => void }
  | {
      readonly status: 'ready';
      readonly view: AbcdeView;
      readonly saving: boolean;
      // Aviso general (falló el guardado, tope de registros, atención cerrada); nulo si no hay.
      readonly notice: string | null;
      // El registro cuya corrección espera la segunda pulsación; nulo si ninguno.
      readonly pendingVoid: string | null;
      readonly mark: (item: TreatmentItem, route?: MisoprostolRoute) => Promise<void>;
      readonly askVoid: (eventId: string) => void;
      readonly cancelVoid: () => void;
      readonly confirmVoid: () => Promise<void>;
    };

type Loaded = {
  readonly key: string;
  readonly state:
    | { readonly status: 'ready'; readonly view: AbcdeView }
    | { readonly status: 'error'; readonly kind: AbcdeErrorKind };
};

export type UseAbcdeInput = {
  readonly attentionId: string;
  readonly userId: string | null;
  // Pide una pasada de sincronización; se invoca después de guardar.
  readonly requestSync?: () => void;
  // Solo para pruebas.
  readonly services?: AbcdeApi;
  readonly pollMs?: number;
};

export const useAbcde = ({
  attentionId,
  userId,
  requestSync,
  services,
  pollMs = REMINDER_POLL_MS,
}: UseAbcdeInput): AbcdeState => {
  const api = useMemo<AbcdeApi>(() => services ?? getAbcdeServices(), [services]);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [tick, setTick] = useState(0);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingVoid, setPendingVoid] = useState<string | null>(null);
  // Una sola escritura a la vez, aunque se toque dos veces antes de que los botones se deshabiliten.
  const busy = useRef(false);
  const mounted = useRef(true);
  const key = `${attentionId}|${userId ?? ''}`;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    api
      .loadAbcde(attentionId, userId ?? '')
      .then((result) => {
        if (!active) {
          return;
        }
        setLoaded({
          key,
          state: result.ok
            ? { status: 'ready', view: result.view }
            : {
                status: 'error',
                kind: result.error === 'REGLAS_NO_DISPONIBLES' ? 'rules' : 'not-found',
              },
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
  }, [api, attentionId, userId, key, tick]);

  // Lee otra vez sin pasar por «cargando»; un fallo deja lo que ya se ve.
  const refresh = useCallback(async (): Promise<void> => {
    try {
      const result = await api.loadAbcde(attentionId, userId ?? '');
      if (mounted.current && result.ok) {
        setLoaded({ key, state: { status: 'ready', view: result.view } });
      }
    } catch {
      // Se conserva la pantalla; el siguiente intento la actualiza.
    }
  }, [api, attentionId, key, userId]);

  const reload = useCallback((): void => {
    setLoaded(null);
    setNotice(null);
    setPendingVoid(null);
    setTick((current) => current + 1);
  }, []);

  const current = loaded !== null && loaded.key === key ? loaded.state : null;
  const readyView = current?.status === 'ready' ? current.view : null;
  const waitingReminder = readyView?.watchReminder === true;

  useEffect(() => {
    if (!waitingReminder) {
      return undefined;
    }
    const timer = setInterval(() => {
      void refresh();
    }, pollMs);
    return () => {
      clearInterval(timer);
    };
  }, [pollMs, refresh, waitingReminder]);

  const mark = useCallback(
    async (item: TreatmentItem, route?: MisoprostolRoute): Promise<void> => {
      if (readyView === null || busy.current) {
        return;
      }
      busy.current = true;
      setSaving(true);
      setNotice(null);
      setPendingVoid(null);
      try {
        const result = await api.markTreatment(
          { attentionId, userId: userId ?? '', item, ...(route === undefined ? {} : { route }) },
          requestSync,
        );
        if (!result.ok) {
          setNotice(writeErrorText(result.error));
        }
        await refresh();
      } catch {
        setNotice(ABCDE_TEXTS.saveFailed);
      } finally {
        busy.current = false;
        if (mounted.current) {
          setSaving(false);
        }
      }
    },
    [api, attentionId, readyView, refresh, requestSync, userId],
  );

  const askVoid = useCallback((eventId: string): void => {
    setNotice(null);
    setPendingVoid(eventId);
  }, []);

  const cancelVoid = useCallback((): void => {
    setPendingVoid(null);
  }, []);

  const confirmVoid = useCallback(async (): Promise<void> => {
    if (readyView === null || busy.current || pendingVoid === null) {
      return;
    }
    busy.current = true;
    setSaving(true);
    setNotice(null);
    try {
      const result = await api.voidTreatment(
        { attentionId, userId: userId ?? '', eventId: pendingVoid },
        requestSync,
      );
      if (!result.ok) {
        setNotice(writeErrorText(result.error));
      }
      setPendingVoid(null);
      await refresh();
    } catch {
      setNotice(ABCDE_TEXTS.saveFailed);
    } finally {
      busy.current = false;
      if (mounted.current) {
        setSaving(false);
      }
    }
  }, [api, attentionId, pendingVoid, readyView, refresh, requestSync, userId]);

  if (current === null) {
    return { status: 'loading' };
  }
  if (current.status === 'error') {
    return { status: 'error', kind: current.kind, reload };
  }
  return {
    status: 'ready',
    view: current.view,
    saving,
    notice,
    pendingVoid,
    mark,
    askVoid,
    cancelVoid,
    confirmVoid,
  };
};
