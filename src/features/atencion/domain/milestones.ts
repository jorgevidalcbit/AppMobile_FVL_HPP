/**
 * Milestones of the stopwatch (HU-12): the minutes of the protocol (5, 10, 15, 20 and 30) with the
 * intervention each one reminds. The list itself comes from the rules (`hitos_min` and
 * `hito_N_texto`, read through the engine, see `application/milestones.ts`); this module only does
 * the arithmetic, as pure functions of the confirmation instant, the current instant and the
 * milestones already delivered. A milestone is due when `minutes * 60 000 ms` have passed since the
 * confirmation (04:59 is not, 05:00 is: CA-12.3); each one is delivered at most once, so what was
 * delivered is an input, never something derived from the clock (CA-12.5, CA-12.15).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

export const MS_PER_MINUTE = 60_000;

// Un aviso «en vivo» es el que vence mientras la app lo está mirando; pasada esta ventana es un aviso tardío
// (la app estaba cerrada o en segundo plano) y solo se muestra, sin sonido ni vibración (CA-12.5).
export const LIVE_ALERT_WINDOW_MS = 15_000;

export type Milestone = {
  readonly minute: number;
  // Intervención del hito, tal como la dan las reglas («diagnóstico», «balón»…).
  readonly intervention: string;
};

export type TimelineState = 'reached' | 'next' | 'pending';

export type TimelinePoint = Milestone & { readonly state: TimelineState };

// MSG-14: «Minuto {hito}: {intervención}.» Es el mismo texto del aviso en pantalla, en la notificación y
// en lo que lee el lector de pantalla (CA-12.4, CA-12.14).
export const milestoneMessage = (milestone: Milestone): string =>
  `Minuto ${milestone.minute}: ${milestone.intervention}.`;

const isMilestone = (value: Milestone): boolean =>
  Number.isInteger(value.minute) && value.minute > 0 && value.intervention.trim().length > 0;

// El catálogo ordenado por minuto, sin hitos inválidos ni repetidos (gana el primero de cada minuto).
export const normalizeMilestones = (milestones: readonly Milestone[]): readonly Milestone[] => {
  const seen = new Set<number>();
  return milestones
    .filter(isMilestone)
    .filter((milestone) => {
      if (seen.has(milestone.minute)) {
        return false;
      }
      seen.add(milestone.minute);
      return true;
    })
    .sort((first, second) => first.minute - second.minute);
};

// Milisegundos desde la confirmación; nunca negativos (si la hora del teléfono retrocede, el cronómetro espera).
export const elapsedSince = (startedAt: number, now: number): number =>
  Math.max(0, now - startedAt);

// Instante en que vence un hito.
export const dueInstantOf = (startedAt: number, minute: number): number =>
  startedAt + minute * MS_PER_MINUTE;

export const isReached = (minute: number, elapsedMs: number): boolean =>
  elapsedMs >= minute * MS_PER_MINUTE;

// Hitos vencidos que todavía no se entregaron, del más viejo al más nuevo.
export const dueMilestones = (
  catalog: readonly Milestone[],
  elapsedMs: number,
  delivered: readonly number[],
): readonly Milestone[] =>
  normalizeMilestones(catalog).filter(
    (milestone) => isReached(milestone.minute, elapsedMs) && !delivered.includes(milestone.minute),
  );

// Hitos que aún no vencen y no se han entregado: son los que se programan como notificación local.
export const upcomingMilestones = (
  catalog: readonly Milestone[],
  elapsedMs: number,
  delivered: readonly number[],
): readonly Milestone[] =>
  normalizeMilestones(catalog).filter(
    (milestone) => !isReached(milestone.minute, elapsedMs) && !delivered.includes(milestone.minute),
  );

// Línea de tiempo de P-07: cada hito alcanzado, el próximo y los pendientes (CA-12.12).
export const timelineOf = (
  catalog: readonly Milestone[],
  elapsedMs: number,
): readonly TimelinePoint[] => {
  const ordered = normalizeMilestones(catalog);
  const nextMinute = ordered.find((milestone) => !isReached(milestone.minute, elapsedMs))?.minute;
  return ordered.map((milestone) => ({
    ...milestone,
    state: isReached(milestone.minute, elapsedMs)
      ? 'reached'
      : milestone.minute === nextMinute
        ? 'next'
        : 'pending',
  }));
};

// El último hito alcanzado (el «minuto actual» de la línea de tiempo); nulo antes del primero.
export const lastReachedOf = (catalog: readonly Milestone[], elapsedMs: number): Milestone | null =>
  [...normalizeMilestones(catalog)].reverse().find((m) => isReached(m.minute, elapsedMs)) ?? null;

export type MilestoneAlert = {
  // El hito que se muestra: el último de los vencidos (CA-12.5).
  readonly milestone: Milestone;
  // Los vencidos anteriores que se dan por entregados sin mostrarlos.
  readonly skipped: readonly Milestone[];
  // El aviso venció hace poco: la app suena y vibra además de mostrarlo.
  readonly live: boolean;
};

// Agrupa los hitos vencidos en un solo aviso: el último se muestra y los demás se dan por entregados.
export const alertOf = (
  due: readonly Milestone[],
  startedAt: number,
  now: number,
): MilestoneAlert | null => {
  const latest = due[due.length - 1];
  if (latest === undefined) {
    return null;
  }
  return {
    milestone: latest,
    skipped: due.slice(0, -1),
    live: now - dueInstantOf(startedAt, latest.minute) <= LIVE_ALERT_WINDOW_MS,
  };
};
