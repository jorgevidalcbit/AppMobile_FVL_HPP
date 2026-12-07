/**
 * Builders of evaluations for the tests of HU-03: a complete draft (the values of the case
 * `medicion_200` of the shared contract, so the canonical text can be compared with it) and a saved
 * measurement event.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  EMPTY_DRAFT,
  newMeasurementEvent,
  type CompleteDraft,
  type MeasurementEvent,
} from '../../src/features/atencion/domain';

export const RULES_VERSION = 'HPP-PARAM-2026-12-03-borrador';

const uuid = (kind: string, n: number): string =>
  `${kind}${n.toString(16).padStart(7, '0')}-0000-4000-8000-000000000000`;

// Los valores de `medicion_200`: 600 mL, 100/60, FC 110 (IC 1,10), 36,5 °C y hemoglobina de 9,5.
export const completeDraft = (overrides: Partial<CompleteDraft> = {}): CompleteDraft => ({
  ...EMPTY_DRAFT,
  bleedingMl: 600,
  method: 'GRADUATED_BAG',
  bleedingTime: 'LESS_THAN_2H',
  abnormalUterineTone: false,
  systolic: 100,
  diastolic: 60,
  heartRate: 110,
  temperatureTenthsC: 365,
  consciousness: 'NORMAL',
  skinColor: 'NORMAL',
  capillaryRefill: 'UP_TO_3S',
  hemoglobinState: 'UNDER_10',
  hemoglobinTenthsGdl: 95,
  collapseOrCoagulopathy: false,
  ...overrides,
});

// Solo los cinco obligatorios: los valores de `medicion_minima_200`.
export const minimalDraft = (overrides: Partial<CompleteDraft> = {}): CompleteDraft => ({
  ...EMPTY_DRAFT,
  bleedingMl: 0,
  bleedingTime: 'TWO_HOURS_OR_MORE',
  systolic: 90,
  diastolic: 50,
  heartRate: 80,
  ...overrides,
});

export type MeasurementSeed = {
  // Atención a la que pertenece (el mismo `n` de `recordsFor`).
  readonly attentionN?: number;
  // Número de la medición dentro de la atención: define el identificador.
  readonly seq?: number;
  readonly occurredAt?: number;
  readonly userId?: string;
  readonly draft?: CompleteDraft;
  readonly rulesVersion?: string;
};

export const measurementFor = ({
  attentionN = 1,
  seq = 1,
  occurredAt = 1_000_000 + seq * 60_000,
  userId = 'user-1',
  draft = completeDraft(),
  rulesVersion = RULES_VERSION,
}: MeasurementSeed = {}): MeasurementEvent =>
  newMeasurementEvent({
    eventId: uuid('8', attentionN * 1000 + seq),
    attentionId: uuid('a', attentionN),
    userId,
    occurredAt,
    offsetMin: -300,
    draft,
    rulesVersion,
  });
