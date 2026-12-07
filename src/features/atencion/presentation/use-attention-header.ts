/**
 * Builds the header of one attention from the database. It reads when it opens and each time
 * `refreshKey` changes (a save, a sync cycle), and while the stopwatch runs it ticks every second
 * so the clock moves without reading the database again. Since HU-07 the facts carry the stage
 * that the rules give for the saved measurements, and the header shows it (D7-13). «Loading» is
 * not stored: it is what the hook says while the last answer was not read for the current key, so
 * no effect sets state synchronously. Since HU-06 a confirmed HPP (read by the rules) turns on the
 * actions «Reevaluar» and «Historial» (D6-09), and since HU-10 the mark of massive hemorrhage that the
 * rules give shows the banner of the header (D10-04). Since HU-12 the stopwatch starts at the
 * confirmation instant of the rules and the next milestone comes from the milestones of the rules.
 *
 * @author Jorge Vidal Orozco
 * @version 1.4.0
 */

import { useEffect, useMemo, useState } from 'react';

import type { HeaderFacts } from '../application/header-facts';
import {
  AVAILABLE_HEADER_ACTIONS,
  buildHeader,
  type HeaderSyncState,
  type HeaderView,
} from '../domain';
import { getAttentionServices } from '../infrastructure/attention-services';

const TICK_MS = 1000;

type Loaded = {
  readonly key: string;
  readonly facts: HeaderFacts | null;
};

export type UseAttentionHeaderInput = {
  readonly attentionId: string;
  // Estado de sincronización que da la feature offline; null mientras se lee.
  readonly syncState: HeaderSyncState | null;
  // Cambia cuando algo pudo cambiar la atención (por ejemplo, el estado de la cola).
  readonly refreshKey?: string;
};

export type AttentionHeaderState = {
  // Null mientras carga, si la atención no existe o si todavía no se conoce su estado de sincronización.
  readonly view: HeaderView | null;
  readonly isLoading: boolean;
};

export const useAttentionHeader = ({
  attentionId,
  syncState,
  refreshKey = '',
}: UseAttentionHeaderInput): AttentionHeaderState => {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [now, setNow] = useState(() => Date.now());
  // Cada lectura nueva (otra atención o un guardado o ciclo de sincronización) tiene su clave.
  const key = `${attentionId}|${refreshKey}`;

  useEffect(() => {
    let active = true;
    getAttentionServices()
      .loadHeaderFacts(attentionId)
      .then((read) => {
        if (active) {
          setLoaded({ key, facts: read });
          setNow(Date.now());
        }
      })
      // Si la base no abre, la pantalla sigue sin cabecera; el error no es de la cabecera.
      .catch(() => {
        if (active) {
          setLoaded({ key, facts: null });
        }
      });
    return () => {
      active = false;
    };
  }, [attentionId, key]);

  // Se conserva lo último leído mientras se lee de nuevo; se está leyendo hasta que llegue la clave.
  const facts = loaded === null ? null : loaded.facts;
  const isLoading = loaded === null || loaded.key !== key;

  const view = useMemo(
    () =>
      facts !== null && syncState !== null
        ? buildHeader({
            attention: facts.attention,
            events: facts.events,
            syncState,
            now,
            derivedStage: facts.stage,
            derivedConfirmed: facts.confirmed,
            derivedConfirmedAt: facts.confirmedAt,
            milestones: facts.milestones,
            derivedMassive: facts.massive,
            actions: AVAILABLE_HEADER_ACTIONS,
          })
        : null,
    [facts, syncState, now],
  );

  const ticking = view !== null && view.stopwatch !== null && !view.closed;
  useEffect(() => {
    if (!ticking) {
      return undefined;
    }
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, [ticking]);

  return { view, isLoading };
};
