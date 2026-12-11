/**
 * Builders for the tests of P-02 and the summary: a view of the patient data as the service returns
 * it, and a clock fixed on 2026-12-04 in Colombia so the ages and the «not in the future» rule do
 * not depend on the day the tests run.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { PatientDataView } from '../../src/features/atencion/application/patient-data-service';
import type { Clock } from '../../src/core/runtime/clock';

// 2026-12-04 10:15 en Colombia (UTC-5).
export const TEST_CLOCK: Clock = {
  now: () => Date.UTC(2026, 11, 4, 15, 15),
  offsetMinutes: () => -300,
};

export const VISIT_DATE = { year: 2026, month: 12, day: 4 } as const;
// El instante de la visita del reloj de pruebas (10:15 en Colombia) y su desplazamiento.
export const VISIT_AT = Date.UTC(2026, 11, 4, 15, 15);
export const VISIT_OFFSET_MIN = -300;

export const emptyPatientView = (overrides: Partial<PatientDataView> = {}): PatientDataView => ({
  data: { birthDate: null, weightTenthsKg: null },
  visitDate: VISIT_DATE,
  visitAt: VISIT_AT,
  visitOffsetMin: VISIT_OFFSET_MIN,
  ageYears: null,
  editable: true,
  ...overrides,
});

// Nacida el 15/03/1995: 31 años a la fecha de la visita.
export const filledPatientView = (overrides: Partial<PatientDataView> = {}): PatientDataView => ({
  data: { birthDate: '1995-03-15', weightTenthsKg: 650 },
  visitDate: VISIT_DATE,
  visitAt: VISIT_AT,
  visitOffsetMin: VISIT_OFFSET_MIN,
  ageYears: 31,
  editable: true,
  ...overrides,
});
