/**
 * Builders of synthetic attentions and events for the header tests. The measurement and decision
 * events belong to later stories, so they are made here with the provisional shapes the header reads.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  newAttention,
  newStartEvent,
  type Attention,
  type ComplexityLevel,
  type DecisionEvent,
  type HeaderStage,
  type HeaderMeasurement,
  type StartEvent,
} from '../../src/features/atencion/domain';

export const HEADER_ATTENTION_ID = 'a0000001-0000-4000-8000-000000000000';
export const T0 = 1_000_000;

export const openAttention = (overrides: Partial<Attention> = {}): Attention => ({
  ...newAttention({
    attentionId: HEADER_ATTENTION_ID,
    visitId: 'b0000001-0000-4000-8000-000000000000',
    userId: 'user-1',
    openedAt: T0,
    openedOffsetMin: -300,
  }),
  ...overrides,
});

export const closedAttention = (): Attention =>
  openAttention({ visitState: 'CLOSED', closedAt: T0 + 3_600_000, closedOffsetMin: -300 });

const base = (eventId: string, occurredAt: number) => ({
  eventId,
  attentionId: HEADER_ATTENTION_ID,
  occurredAt,
  offsetMin: -300,
  userId: 'user-1',
  parameterVersionId: null,
  contentVersionId: null,
  correctsEventId: null,
  correctionReason: null,
  recordedSeq: null,
});

export const startEvent = (
  complexity: ComplexityLevel = 'LOW',
  eventId = 'e-start',
  occurredAt = T0,
): StartEvent =>
  newStartEvent({
    eventId,
    attentionId: HEADER_ATTENTION_ID,
    userId: 'user-1',
    occurredAt,
    offsetMin: -300,
    complexity,
  });

export type MeasurementOptions = {
  readonly eventId?: string;
  readonly at?: number;
  readonly ic?: number | null;
  readonly volumeMl?: number | null;
  readonly confirmed?: boolean;
};

export const measurementEvent = ({
  eventId = 'e-measure',
  at = T0 + 60_000,
  ic = 1.1,
  volumeMl = 500,
  confirmed = true,
}: MeasurementOptions = {}): HeaderMeasurement => ({
  ...base(eventId, at),
  class: 'HPP_MEDICION',
  confirmed,
  ic,
  volumeMl,
});

export type DecisionOptions = {
  readonly eventId?: string;
  readonly at?: number;
  readonly confirmsHpp?: boolean;
  readonly stage?: HeaderStage | null;
  readonly massive?: boolean | null;
};

export const decisionEvent = ({
  eventId = 'e-decision',
  at = T0 + 120_000,
  confirmsHpp = true,
  stage = 1,
  massive = null,
}: DecisionOptions = {}): DecisionEvent => ({
  ...base(eventId, at),
  class: 'HPP_DECISION',
  confirmsHpp,
  stage,
  massive,
});
