/**
 * The rows of P-04 «Resumen antes de confirmar»: the draft grouped in the same three blocks as P-03,
 * each value as the person reads it (units, «Sí»/«No», «Sin dato»). Pure code: the screen only draws
 * these rows, and a test checks that a complete draft shows every field and that no value is
 * invented for an empty one.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  formatTenths,
  hemoglobinStateOf,
  type EvaluationDraft,
  type EvaluationField,
} from '../../atencion';
import {
  BLEEDING_TIME_LABELS,
  CAPILLARY_REFILL_LABELS,
  CONSCIOUSNESS_LABELS,
  EVALUATION_TEXTS,
  FIELD_NAMES,
  HEMOGLOBIN_STATE_LABELS,
  METHOD_LABELS,
  NO_LABEL,
  SKIN_COLOR_LABELS,
  YES_LABEL,
} from './evaluation-texts';

export type SummaryRow = {
  readonly field: EvaluationField;
  readonly label: string;
  readonly value: string;
};

export type SummaryBlock = {
  readonly id: 'bleeding' | 'vitals' | 'findings';
  readonly title: string;
  readonly rows: readonly SummaryRow[];
};

const EMPTY = EVALUATION_TEXTS.noAnswer;

const labelled = <Value extends string>(
  labels: Readonly<Record<Value, string>>,
  value: Value | null,
): string => (value === null ? EMPTY : labels[value]);

const yesNo = (value: boolean | null): string =>
  value === null ? EMPTY : value ? YES_LABEL : NO_LABEL;

const withUnit = (value: number | null, unit: string): string =>
  value === null ? EMPTY : `${value.toString()} ${unit}`;

const row = (field: EvaluationField, value: string): SummaryRow => ({
  field,
  label: FIELD_NAMES[field],
  value,
});

// Hemoglobina: el valor exacto si lo hay y el estado que se guardaría (nunca «no disponible» con valor).
const hemoglobinText = (draft: EvaluationDraft): string => {
  const state = hemoglobinStateOf({
    manualState: draft.hemoglobinState,
    tenthsGdl: draft.hemoglobinTenthsGdl,
  });
  const value =
    draft.hemoglobinTenthsGdl === null ? null : `${formatTenths(draft.hemoglobinTenthsGdl)} g/dL`;
  if (value === null) {
    return state === null ? EMPTY : HEMOGLOBIN_STATE_LABELS[state];
  }
  return state === null ? value : `${value} (${HEMOGLOBIN_STATE_LABELS[state]})`;
};

export const summaryBlocksOf = (draft: EvaluationDraft): readonly SummaryBlock[] => [
  {
    id: 'bleeding',
    title: EVALUATION_TEXTS.bleedingBlock,
    rows: [
      row('bleedingMl', withUnit(draft.bleedingMl, 'mL')),
      row('method', labelled(METHOD_LABELS, draft.method)),
      row('bleedingTime', labelled(BLEEDING_TIME_LABELS, draft.bleedingTime)),
    ],
  },
  {
    id: 'vitals',
    title: EVALUATION_TEXTS.vitalsBlock,
    rows: [
      row('systolic', withUnit(draft.systolic, 'mmHg')),
      row('diastolic', withUnit(draft.diastolic, 'mmHg')),
      row('heartRate', withUnit(draft.heartRate, 'lpm')),
      row(
        'temperatureTenthsC',
        draft.temperatureTenthsC === null ? EMPTY : `${formatTenths(draft.temperatureTenthsC)} °C`,
      ),
    ],
  },
  {
    id: 'findings',
    title: EVALUATION_TEXTS.findingsBlock,
    rows: [
      row('abnormalUterineTone', yesNo(draft.abnormalUterineTone)),
      row('consciousness', labelled(CONSCIOUSNESS_LABELS, draft.consciousness)),
      row('skinColor', labelled(SKIN_COLOR_LABELS, draft.skinColor)),
      row('capillaryRefill', labelled(CAPILLARY_REFILL_LABELS, draft.capillaryRefill)),
      row('hemoglobinTenthsGdl', hemoglobinText(draft)),
      row('collapseOrCoagulopathy', yesNo(draft.collapseOrCoagulopathy)),
    ],
  },
];
