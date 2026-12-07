/**
 * Builders for the tests of the diagnosis result of HU-04: measurements one minute apart that are
 * replayed by the rules engine and read back as the diagnosis of P-05.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { readDiagnosis, type Diagnosis } from '../../src/features/atencion/application/diagnosis';
import { reconstructState } from '../../src/features/atencion/application/reconstruct-state';
import type { CompleteDraft, MeasurementEvent } from '../../src/features/atencion/domain';
import { PORT } from '../core/motor/support';
import { completeDraft, measurementFor } from './measurement-fixtures';

export const PATIENT = { birthDate: '1994-03-07', weightTenthsKg: 655 };

export const FIRST_AT = Date.UTC(2026, 11, 4, 3, 30);

// Una medición sin ningún signo: 110/70, FC 80, tono normal y menos de 2 horas.
export const CALM: Partial<CompleteDraft> = {
  bleedingMl: 100,
  bleedingTime: 'LESS_THAN_2H',
  abnormalUterineTone: false,
  systolic: 110,
  diastolic: 70,
  heartRate: 80,
};

export const measurementsOf = (
  drafts: readonly Partial<CompleteDraft>[],
  offsetMin = -300,
): readonly MeasurementEvent[] =>
  drafts.map((draft, index) => ({
    ...measurementFor({
      seq: index + 1,
      occurredAt: FIRST_AT + index * 60_000,
      draft: completeDraft({ ...CALM, ...draft }),
    }),
    offsetMin,
  }));

export const stateOf = (measurements: readonly MeasurementEvent[]) =>
  reconstructState({ motor: PORT, level: 'LOW', patient: PATIENT, measurements });

export const diagnosisOf = (drafts: readonly Partial<CompleteDraft>[]): Diagnosis | null => {
  const measurements = measurementsOf(drafts);
  return readDiagnosis({ motor: PORT, state: stateOf(measurements), measurements });
};
