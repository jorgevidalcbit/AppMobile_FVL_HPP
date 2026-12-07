/**
 * The activation of the attention as the activation service gives it, for the render and route tests
 * of P-07 (HU-11). It is plain data: no database is needed to show it.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ActivationView } from '../../src/features/atencion/application/activation-service';
import type { ComplexityLevel } from '../../src/features/atencion/domain';

// 04/12/2026 03:31 UTC es 22:31 del 3 de diciembre en Colombia (UTC-5).
export const DONE_AT = { occurredAt: Date.UTC(2026, 11, 4, 3, 31), offsetMin: -300 } as const;
export const DONE_CLOCK = '22:31';

export const activationViewOf = (overrides: Partial<ActivationView> = {}): ActivationView => ({
  activation: { teamDefined: false, leader: null },
  level: 'LOW' satisfies ComplexityLevel,
  doneAt: null,
  open: true,
  ...overrides,
});

export const doneActivationView = (
  leader: string | null = 'Dra. Perez',
  overrides: Partial<ActivationView> = {},
): ActivationView =>
  activationViewOf({
    activation: { teamDefined: true, leader },
    doneAt: DONE_AT,
    ...overrides,
  });
