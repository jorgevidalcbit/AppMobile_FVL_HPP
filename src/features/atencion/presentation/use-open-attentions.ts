/**
 * Open attentions of the user for the home screen. It reads when it opens, when the user changes,
 * when `refreshKey` changes (a sync cycle) and when an attention is created, and it offers the
 * list while the button to start one is already active (the list never blocks the screen).
 * «Loading» is not stored: it is what the hook says while the last answer was not read for the
 * current key, so no effect sets state synchronously. The list of another user is never offered.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.1
 */

import { useEffect, useState } from 'react';

import type { OpenAttentionSummary } from '../application/open-attentions';
import { getAttentionServices } from '../infrastructure/attention-services';
import { useAttentionStore } from './attention-store';

export type OpenAttentionsState = {
  readonly attentions: readonly OpenAttentionSummary[];
  readonly isLoading: boolean;
};

const NONE: readonly OpenAttentionSummary[] = [];

type Loaded = {
  readonly key: string;
  readonly userId: string;
  readonly attentions: readonly OpenAttentionSummary[];
};

export const useOpenAttentions = (userId: string | null, refreshKey = ''): OpenAttentionsState => {
  const listVersion = useAttentionStore((state) => state.listVersion);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // Cada lectura nueva (otro usuario, un ciclo de sincronización o una atención creada) tiene su
  // clave.
  const key = `${userId ?? ''}|${refreshKey}|${listVersion.toString()}`;

  useEffect(() => {
    if (userId === null) {
      return undefined;
    }
    let active = true;
    getAttentionServices()
      .listOpen(userId)
      .then((list) => {
        if (active) {
          setLoaded({ key, userId, attentions: list });
        }
      })
      // Si la base no abre, el inicio sigue con su botón principal; el error no es de la lista.
      .catch(() => {
        if (active) {
          setLoaded({ key, userId, attentions: NONE });
        }
      });
    return () => {
      active = false;
    };
  }, [userId, key]);

  if (userId === null) {
    return { attentions: NONE, isLoading: false };
  }
  // Se conserva la última lista del mismo usuario mientras se lee de nuevo.
  const sameUser = loaded !== null && loaded.userId === userId;
  return {
    attentions: sameUser ? loaded.attentions : NONE,
    isLoading: loaded === null || loaded.key !== key,
  };
};
