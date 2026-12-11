/**
 * History and current value of the «Tono uterino anormal» of an attention (HUHPP_003, scenario 2.1;
 * HUHPP_006, scenario 2). Every confirmed evaluation that records the tone stores it with its own
 * date and time and none is overwritten, so the history is the list of those records. The current
 * value is the last one registered: an evaluation that leaves the tone unanswered registers nothing,
 * so it neither adds a record nor replaces the current value. It is the input of the decision about
 * keeping the uterus (HU-15, Estadio III), which is not built yet.
 *
 * It does not take part in the diagnosis: each evaluation is judged only with its own data (HUHPP_006),
 * and the engine reads the tone of the measurement it is judging, never this value.
 *
 * Pure code: it reads the saved measurements and changes nothing.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { compareEvents, type MeasurementEvent } from './clinical-event';

// Un valor registrado del tono, con la hora (y el desplazamiento horario) de la evaluación que lo trajo.
export type UterineToneRecord = {
  readonly eventId: string;
  readonly abnormal: boolean;
  readonly recordedAt: number;
  readonly offsetMin: number;
};

// Todos los valores registrados, del más antiguo al más reciente (mismo orden que el resto de los eventos).
export const uterineToneHistoryOf = (
  measurements: readonly MeasurementEvent[],
): readonly UterineToneRecord[] =>
  [...measurements].sort(compareEvents).flatMap((event) =>
    event.abnormalUterineTone === null
      ? []
      : [
          {
            eventId: event.eventId,
            abnormal: event.abnormalUterineTone,
            recordedAt: event.occurredAt,
            offsetMin: event.offsetMin,
          },
        ],
  );

// El valor vigente: el último registrado; nulo si ninguna evaluación lo registró.
export const currentUterineToneOf = (
  measurements: readonly MeasurementEvent[],
): UterineToneRecord | null => uterineToneHistoryOf(measurements).at(-1) ?? null;
