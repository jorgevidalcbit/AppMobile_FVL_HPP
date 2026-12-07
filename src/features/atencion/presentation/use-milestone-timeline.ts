/**
 * Data of the timeline of P-07 (HU-12, CA-12.12): the milestones of the rules, the confirmation
 * instant of the attention and the clock, recomputed every second while the attention is open. It
 * reads the header facts once; the stopwatch itself is the header's (one per attention, N-06).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.1
 */

import { useEffect, useMemo, useState } from 'react';

import type { HeaderFacts } from '../application/header-facts';
import { elapsedSince, isOpen, timelineOf, type TimelinePoint } from '../domain';
import { getAttentionServices } from '../infrastructure/attention-services';
import { formatElapsed } from './components/stopwatch';

const TICK_MS = 1000;

export type MilestoneTimelineState =
  | { readonly status: 'loading' }
  // Sin HPP confirmada (o sin reglas) no hay línea de tiempo.
  | { readonly status: 'empty' }
  | { readonly status: 'ready'; readonly points: readonly TimelinePoint[]; readonly clock: string };

export type UseMilestoneTimelineInput = {
  readonly attentionId: string;
  readonly load?: (attentionId: string) => Promise<HeaderFacts | null>;
  readonly now?: () => number;
};

export const useMilestoneTimeline = ({
  attentionId,
  load,
  now = Date.now,
}: UseMilestoneTimelineInput): MilestoneTimelineState => {
  const [facts, setFacts] = useState<{ readonly id: string; readonly value: HeaderFacts | null }>();
  const [instant, setInstant] = useState(() => now());

  useEffect(() => {
    let active = true;
    const read = load ?? ((id: string) => getAttentionServices().loadHeaderFacts(id));
    // Un fallo al pedir los servicios (no solo al leer) deja la línea de tiempo vacía, no rompe la pantalla.
    Promise.resolve()
      .then(() => read(attentionId))
      .then((value) => {
        if (active) {
          setFacts({ id: attentionId, value });
          setInstant(now());
        }
      })
      .catch(() => {
        if (active) {
          setFacts({ id: attentionId, value: null });
        }
      });
    return () => {
      active = false;
    };
    // `load` y `now` son del llamador (pruebas); la lectura es por atención.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attentionId]);

  const value = facts?.id === attentionId ? facts.value : undefined;
  const running = value?.confirmedAt != null && isOpen(value.attention);
  useEffect(() => {
    if (!running) {
      return undefined;
    }
    const timer = setInterval(() => setInstant(now()), TICK_MS);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  return useMemo((): MilestoneTimelineState => {
    if (facts === undefined || facts.id !== attentionId) {
      return { status: 'loading' };
    }
    const read = facts.value;
    if (read === null || read.confirmedAt === null || read.milestones.length === 0) {
      return { status: 'empty' };
    }
    // Con la atención cerrada el cronómetro se detuvo en la hora del cierre (CA-12.13).
    const until = read.attention.closedAt ?? instant;
    const elapsedMs = elapsedSince(read.confirmedAt, until);
    return {
      status: 'ready',
      points: timelineOf(
        read.milestones.map((milestone) => ({
          minute: milestone.minute,
          intervention: milestone.label,
        })),
        elapsedMs,
      ),
      clock: formatElapsed(elapsedMs),
    };
  }, [facts, attentionId, instant]);
};
