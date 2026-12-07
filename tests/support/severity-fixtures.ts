/**
 * Builders for the tests of the stage of HU-07: measurements one minute apart that are replayed by
 * the rules engine and read back as the stage of P-06.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { readSeverity, type Severity } from '../../src/features/atencion/application/severity';
import type { CompleteDraft, MeasurementEvent } from '../../src/features/atencion/domain';
import { PORT } from '../core/motor/support';
import { measurementsOf, stateOf } from './diagnosis-fixtures';

export const severityOfMeasurements = (
  measurements: readonly MeasurementEvent[],
): Severity | null => readSeverity({ motor: PORT, state: stateOf(measurements), measurements });

export const severityOf = (drafts: readonly Partial<CompleteDraft>[]): Severity | null =>
  severityOfMeasurements(measurementsOf(drafts));

// IC exacto con dos decimales: FC y TAS con TAS 100 (IC = FC / 100).
export const withIc = (ic: number): Partial<CompleteDraft> => ({
  heartRate: Math.round(ic * 100),
  systolic: 100,
  diastolic: 60,
});
