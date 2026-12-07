/**
 * The lines the summary of an attention shows about the last confirmed evaluation (HU-03): volume,
 * blood pressure, heart rate, shock index and the time. Pure code, so a test reads them without
 * rendering anything. The values are the ones of the saved measurement; nothing is calculated here
 * but the text (the shock index comes from the rules engine). HU-04 adds the lines of the diagnosis
 * result and of the closed attention.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import { formatVisitDateTime } from '../domain';
import { ATTENTION_TEXTS } from './attention-texts';
import type { DiagnosisSummary, EvaluationSummary } from './use-attention-summary';

export type EvaluationLine = {
  readonly id: 'bleeding' | 'pressure' | 'heart-rate' | 'ic' | 'at';
  readonly text: string;
};

export const evaluationLinesOf = (evaluation: EvaluationSummary): readonly EvaluationLine[] => [
  {
    id: 'bleeding',
    text: `${ATTENTION_TEXTS.evaluationBleeding}: ${evaluation.bleedingMl.toString()} mL`,
  },
  {
    id: 'pressure',
    text: `${ATTENTION_TEXTS.evaluationPressure}: ${evaluation.systolic.toString()}/${evaluation.diastolic.toString()} mmHg`,
  },
  {
    id: 'heart-rate',
    text: `${ATTENTION_TEXTS.evaluationHeartRate}: ${evaluation.heartRate.toString()} lpm`,
  },
  {
    id: 'ic',
    text: `${ATTENTION_TEXTS.evaluationShockIndex}: ${
      evaluation.shockIndex ?? ATTENTION_TEXTS.evaluationShockIndexMissing
    }`,
  },
  {
    id: 'at',
    text: `${ATTENTION_TEXTS.evaluationAt}: ${formatVisitDateTime(
      evaluation.occurredAt,
      evaluation.offsetMin,
    )}`,
  },
];

// El resultado del diagnóstico en una línea; el criterio es el de la primera confirmación.
export const diagnosisLineOf = (diagnosis: DiagnosisSummary): string =>
  diagnosis.result === 'CONFIRMED'
    ? ATTENTION_TEXTS.diagnosisConfirmed(diagnosis.criterion)
    : ATTENTION_TEXTS.diagnosisNotMet;

// Una atención cerrada solo se cierra con «No cumple» (R-DX-06): así lo dice; sin resultado legible
// (por ejemplo sin reglas) dice solo que está cerrada.
export const closedLineOf = (diagnosis: DiagnosisSummary | null): string =>
  diagnosis?.result === 'NOT_MET' ? ATTENTION_TEXTS.closedNotMet : ATTENTION_TEXTS.closedGeneric;
