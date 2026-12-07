/**
 * Closing an attention whose result is «No cumple» (HU-04, R-DX-06, V-34): the closing is one more
 * visit state change (`CLOSED`, with the next order, a fixed reason and `continuesAttention = false`),
 * the closing time on the attention and the final step `FIN-NEG`. Pure code: the rules engine decides
 * whether the attention may close (application layer); this module only builds the records.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { isOpen, type Attention } from './attention';
import type { VisitStateChange } from './clinical-event';

// Motivo que el sistema pone al cierre con resultado negativo (constante, como los de las
// correcciones del inicio): la persona no escribe motivo.
export const NOT_MET_CLOSE_REASON = 'RESULTADO_NO_CUMPLE';

// Paso final de una atención cerrada con resultado negativo (nodo `FIN-NEG` del flujograma).
export const CLOSED_STEP = 'FIN-NEG';

export type ClosureInput = {
  readonly attention: Attention;
  readonly stateChanges: readonly VisitStateChange[];
  readonly stateId: string;
  readonly userId: string;
  readonly now: number;
  readonly offsetMin: number;
};

export type Closure = {
  // La atención ya cerrada, con la revisión local siguiente.
  readonly attention: Attention;
  readonly stateChange: VisitStateChange;
};

const lastOrder = (changes: readonly VisitStateChange[]): number =>
  changes.reduce((last, change) => Math.max(last, change.ord), 0);

// Nulo si la atención ya está cerrada o si la hora es anterior a la apertura: el cierre nunca deja
// una atención incoherente (I-A3).
export const closureOf = ({
  attention,
  stateChanges,
  stateId,
  userId,
  now,
  offsetMin,
}: ClosureInput): Closure | null => {
  if (
    !isOpen(attention) ||
    !Number.isFinite(now) ||
    !Number.isInteger(offsetMin) ||
    now < attention.openedAt
  ) {
    return null;
  }
  return {
    attention: {
      ...attention,
      visitState: 'CLOSED',
      closedAt: now,
      closedOffsetMin: offsetMin,
      currentStep: CLOSED_STEP,
      localRevision: attention.localRevision + 1,
    },
    stateChange: {
      id: stateId,
      attentionId: attention.attentionId,
      ord: lastOrder(stateChanges) + 1,
      state: 'CLOSED',
      occurredAt: now,
      offsetMin,
      userId,
      reason: NOT_MET_CLOSE_REASON,
      continuesAttention: false,
    },
  };
};
