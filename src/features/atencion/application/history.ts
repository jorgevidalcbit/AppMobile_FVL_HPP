/**
 * Reading the history of measurements of an attention (E-09, P-13) from the state the rules engine
 * rebuilds from the saved measurements. The history is calculated, never stored (D-E9-02): each row
 * is a saved measurement with what was typed, the IC and the result that the rules give it, and the
 * stage that measurement calculates. Rows go from the most recent to the oldest and the order does
 * not depend on the order the events were saved in. The thresholds belong to the engine: this
 * module copies none. Pure code.
 *
 * Steps and interventions with their time (CA-E09.2) do not exist yet: the stories that mark them
 * (HU-14 onwards) fill `steps`; until then the list is always empty.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { EstadoSesion } from '../../../core/motor';
import { compareEvents, type MeasurementEvent } from '../domain';
import { isStage, type Stage } from './severity';

// Resultado de UNA medición según las reglas: «cumple» la definición o «no cumple». Una medición que
// no cumple, posterior a la confirmación, no revierte el diagnóstico (N-12): eso lo dice P-05.
export type MeasurementResult = 'MET' | 'NOT_MET';

export type HistoryRow = {
  readonly eventId: string;
  // Posición en el orden de eventos (1 es la primera medición de la atención).
  readonly number: number;
  readonly at: number;
  readonly offsetMin: number;
  readonly bleedingMl: number;
  readonly systolic: number;
  readonly diastolic: number;
  readonly heartRate: number;
  readonly shockIndex: number | null;
  readonly result: MeasurementResult;
  // Estadio que calcula esta medición; nulo si no asigna estadio (antes de la primera que cumple, o
  // sin estadio por IC ni por volumen).
  readonly stage: Stage | null;
};

// Un paso o una intervención marcada con su hora (los escriben HU-14 en adelante).
export type HistoryStep = {
  readonly id: string;
  readonly at: number;
  readonly offsetMin: number;
  readonly label: string;
};

export type History = {
  // De la más reciente a la más antigua (CA-E09.1).
  readonly rows: readonly HistoryRow[];
  readonly steps: readonly HistoryStep[];
};

export type ReadHistoryInput = {
  // Estado reconstruido con todas las mediciones (`reconstructState`).
  readonly state: EstadoSesion;
  readonly measurements: readonly MeasurementEvent[];
};

export const readHistory = ({ state, measurements }: ReadHistoryInput): History => {
  const ordered = [...measurements].sort(compareEvents);
  // `reconstructState` ya comprobó que cada medición se reaplicó: el estado tiene una por evento.
  if (state.mediciones.length !== ordered.length) {
    throw new Error('The rebuilt state does not match the saved measurements');
  }
  // Solo asignan estadio las mediciones desde la primera que cumple (R-ES-01 a R-ES-03).
  const firstMet = state.mediciones.findIndex((measurement) => measurement.resultado === 'hpp');
  const rows = ordered.map((event, index): HistoryRow => {
    const measurement = state.mediciones[index];
    if (measurement === undefined) {
      throw new Error('The rebuilt state does not match the saved measurements');
    }
    const calculated = measurement.estadio_calculado;
    return {
      eventId: event.eventId,
      number: index + 1,
      at: event.occurredAt,
      offsetMin: event.offsetMin,
      bleedingMl: event.bleedingMl,
      systolic: event.systolic,
      diastolic: event.diastolic,
      heartRate: event.heartRate,
      shockIndex: measurement.ic,
      result: measurement.resultado === 'hpp' ? 'MET' : 'NOT_MET',
      stage: firstMet !== -1 && index >= firstMet && isStage(calculated) ? calculated : null,
    };
  });
  return { rows: rows.reverse(), steps: [] };
};
