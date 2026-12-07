/**
 * View model of the persistent header P-00 (F9), built as a pure function from the attention and its
 * events. The same facts always give the same header, whatever order the events were saved in.
 *
 * The level, the code, the sync state and (since HU-03) the last measurement have data, and since
 * HU-07 so does the stage, which arrives as a value calculated by the rules (`derivedStage`), and
 * since HU-10 the mark of massive hemorrhage (`derivedMassive`, sticky like the rule). The
 * stopwatch and the actions are typed slots that stay empty until their stories write the
 * events below (the shape of `DecisionEvent` is PROVISIONAL: the story that writes each event maps
 * its real fields to it). Since HU-12 the stopwatch starts at the confirmation instant that the rules
 * give (`derivedConfirmedAt`, `t_confirmacion`: one stopwatch per attention, N-06) and the milestones
 * come from the rules too. `HeaderMeasurement` is not the stored measurement: `loadHeaderFacts`
 * builds it from each one, computing the IC with the rules engine. Tested with synthetic events.
 *
 * @author Jorge Vidal Orozco
 * @version 1.6.0
 */

import { isOpen, type Attention } from './attention';
import { attentionCodeOf } from './attention-code';
import { compareEvents, type ClinicalEvent, type StartEvent } from './clinical-event';
import type { ComplexityLevel } from './complexity-level';
import { formatIC, isValidIC } from './format-ic';

// Mismos cinco valores que el estado visible de sincronización; este módulo no depende de la feature offline.
export type HeaderSyncState = 'saved' | 'pending' | 'synced' | 'error' | 'conflict';

export type HeaderStage = 1 | 2 | 3;

export type HeaderAction = 'reevaluate' | 'history' | 'contact-padrino';

export const HEADER_ACTIONS: readonly HeaderAction[] = ['reevaluate', 'history', 'contact-padrino'];

// Las acciones que la app ofrece con una HPP confirmada: «Reevaluar» e «Historial» (HU-06, E-09) y
// «Contactar Hospital Padrino» (HU-13, R-PD-03).
export const AVAILABLE_HEADER_ACTIONS: readonly HeaderAction[] = HEADER_ACTIONS;

export type HeaderStopwatch = {
  readonly startedAt: number;
  readonly elapsedMs: number;
};

export type HeaderMilestone = {
  readonly minute: number;
  readonly label: string;
};

export type HeaderView = {
  readonly attentionId: string;
  readonly code: string;
  readonly level: ComplexityLevel | null;
  readonly syncState: HeaderSyncState;
  // Texto ya formateado («1,10»); null mientras no haya una medición confirmada.
  readonly ic: string | null;
  readonly volumeMl: number | null;
  readonly stage: HeaderStage | null;
  readonly massive: boolean;
  readonly stopwatch: HeaderStopwatch | null;
  readonly nextMilestone: HeaderMilestone | null;
  readonly actions: readonly HeaderAction[];
  readonly closed: boolean;
};

// Lo que la cabecera necesita de una medición confirmada (HU-03): el IC ya calculado y el volumen.
export type HeaderMeasurement = ClinicalEvent & {
  readonly class: 'HPP_MEDICION';
  readonly confirmed: boolean;
  readonly ic: number | null;
  readonly volumeMl: number | null;
};

// PROVISIONAL: lo escriben las historias de decisión (HU-07, HU-10). `null` = esa decisión no dice nada del dato.
export type DecisionEvent = ClinicalEvent & {
  readonly class: 'HPP_DECISION';
  readonly confirmsHpp: boolean;
  readonly stage: HeaderStage | null;
  readonly massive: boolean | null;
};

export type HeaderEvent = ClinicalEvent | StartEvent | HeaderMeasurement | DecisionEvent;

export type BuildHeaderInput = {
  readonly attention: Attention;
  readonly events: readonly HeaderEvent[];
  readonly syncState: HeaderSyncState;
  readonly now: number;
  // Hitos del cronómetro (los define la historia del cronómetro); sin ellos no hay «próximo hito».
  readonly milestones?: readonly HeaderMilestone[];
  // Estadio calculado con las reglas (HU-07). El estadio de un evento de decisión, si existe, manda.
  readonly derivedStage?: HeaderStage | null;
  // HPP confirmada según las reglas (HU-06): habilita las acciones aunque no exista un evento de decisión.
  readonly derivedConfirmed?: boolean;
  // Instante de la confirmación según las reglas (HU-12, `t_confirmacion`): inicia el cronómetro cuando no
  // hay un evento de decisión. Sin HPP confirmada no se usa.
  readonly derivedConfirmedAt?: number | null;
  // Marca de hemorragia masiva según las reglas (HU-10). Con la HPP confirmada, una marca en «Sí» (de las
  // reglas o de un evento de decisión) se muestra siempre: una vez activa no se apaga (R-MA-01).
  readonly derivedMassive?: boolean;
  // Acciones que se ofrecen con una HPP confirmada; por omisión las tres del contrato del encabezado.
  readonly actions?: readonly HeaderAction[];
};

const MS_PER_MINUTE = 60_000;

const field = (event: object, key: string): unknown => Reflect.get(event, key);

const isStartEvent = (event: HeaderEvent): event is StartEvent =>
  event.class === 'HPP_INICIO' &&
  (field(event, 'complexity') === 'LOW' || field(event, 'complexity') === 'MEDIUM_HIGH');

const isMeasurement = (event: HeaderEvent): event is HeaderMeasurement =>
  event.class === 'HPP_MEDICION' && field(event, 'confirmed') === true;

const isDecision = (event: HeaderEvent): event is DecisionEvent =>
  event.class === 'HPP_DECISION' && typeof field(event, 'confirmsHpp') === 'boolean';

const isStage = (value: unknown): value is HeaderStage => value === 1 || value === 2 || value === 3;

const lastOf = <T>(items: readonly T[]): T | undefined => items[items.length - 1];

const validVolume = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

const nextMilestoneAfter = (
  milestones: readonly HeaderMilestone[],
  elapsedMs: number,
): HeaderMilestone | null =>
  [...milestones]
    .sort((first, second) => first.minute - second.minute)
    .find((milestone) => milestone.minute * MS_PER_MINUTE > elapsedMs) ?? null;

// Nivel de la atención: el del primer evento de inicio por hora. Nulo mientras no haya evento de inicio.
export const levelOf = (events: readonly HeaderEvent[]): ComplexityLevel | null =>
  [...events].sort(compareEvents).find(isStartEvent)?.complexity ?? null;

export const buildHeader = ({
  attention,
  events,
  syncState,
  now,
  milestones = [],
  derivedStage = null,
  derivedConfirmed = false,
  derivedConfirmedAt = null,
  derivedMassive = false,
  actions = HEADER_ACTIONS,
}: BuildHeaderInput): HeaderView => {
  // Se ordena por (hora, identificador): el orden en que se guardaron no cambia el resultado.
  const ordered = [...events].sort(compareEvents);
  const level = levelOf(ordered);

  const measurement = lastOf(ordered.filter(isMeasurement));
  const icValue = measurement?.ic;
  const ic = typeof icValue === 'number' && isValidIC(icValue) ? formatIC(icValue) : null;
  const volume = measurement?.volumeMl;
  const volumeMl = validVolume(volume) ? volume : null;

  const decisions = ordered.filter(isDecision);
  const confirmation = decisions.find((decision) => decision.confirmsHpp);
  const confirmed = confirmation !== undefined;

  const decidedStage = confirmed
    ? (lastOf(decisions.filter((decision) => isStage(decision.stage)))?.stage ?? null)
    : null;
  const stage = decidedStage ?? derivedStage;
  const decidedMassive = confirmed
    ? lastOf(decisions.filter((decision) => typeof decision.massive === 'boolean'))?.massive
    : undefined;
  const massive = decidedMassive === true || ((confirmed || derivedConfirmed) && derivedMassive);
  // El evento de decisión manda; si no existe, la hora de confirmación que dan las reglas (HU-12).
  const startedAt =
    confirmation?.occurredAt ??
    (derivedConfirmed && Number.isFinite(derivedConfirmedAt) ? derivedConfirmedAt : null);
  const stopwatch: HeaderStopwatch | null =
    startedAt === null ? null : { startedAt, elapsedMs: Math.max(0, now - startedAt) };

  return {
    attentionId: attention.attentionId,
    code: attentionCodeOf(attention.attentionId),
    level,
    syncState,
    ic,
    volumeMl,
    stage,
    massive,
    stopwatch,
    nextMilestone: stopwatch ? nextMilestoneAfter(milestones, stopwatch.elapsedMs) : null,
    actions: confirmed || derivedConfirmed ? actions : [],
    closed: !isOpen(attention),
  };
};
