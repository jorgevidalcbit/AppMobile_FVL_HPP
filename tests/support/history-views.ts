/**
 * Histories as the clinical flow service gives them, for the render tests of P-13 and the routes
 * (E-09). They are plain data: no rules engine is needed to show them.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type {
  HistoryView,
  LoadHistoryResult,
} from '../../src/features/atencion/application/clinical-flow-service';
import type { HistoryRow } from '../../src/features/atencion/application/history';

// 04/12/2026 03:30 UTC es 22:30 del 3 de diciembre en Colombia (UTC-5).
export const HISTORY_FIRST_AT = Date.UTC(2026, 11, 4, 3, 30);

export const historyRow = (overrides: Partial<HistoryRow> = {}): HistoryRow => ({
  eventId: 'm-1',
  number: 1,
  at: HISTORY_FIRST_AT,
  offsetMin: -300,
  bleedingMl: 1200,
  systolic: 90,
  diastolic: 60,
  heartRate: 120,
  shockIndex: 1.33,
  result: 'MET',
  stage: 2,
  ...overrides,
});

// Tres mediciones: la primera confirma en estadio II, la segunda baja a I y la tercera no cumple.
export const threeRows = (): readonly HistoryRow[] => [
  historyRow({
    eventId: 'm-3',
    number: 3,
    at: HISTORY_FIRST_AT + 120_000,
    bleedingMl: 100,
    systolic: 110,
    diastolic: 70,
    heartRate: 80,
    shockIndex: 0.73,
    result: 'NOT_MET',
    stage: 1,
  }),
  historyRow({
    eventId: 'm-2',
    number: 2,
    at: HISTORY_FIRST_AT + 60_000,
    bleedingMl: 600,
    systolic: 100,
    diastolic: 60,
    heartRate: 80,
    shockIndex: 0.8,
    result: 'MET',
    stage: 1,
  }),
  historyRow(),
];

export const historyViewOf = (
  rows: readonly HistoryRow[] = threeRows(),
  open = true,
): LoadHistoryResult => {
  const view: HistoryView = { history: { rows, steps: [] }, open };
  return { ok: true, view };
};
