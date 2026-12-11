/**
 * Sí / No of P-03 (abnormal uterine tone, collapse or coagulopathy): a `ChoiceGroup` with the two
 * options side by side. With `optionLabels` the options say their own text (the uterine tone tells
 * when to choose each one, HUHPP_003) and, being longer, are stacked. The value can stay unanswered:
 * touching the chosen option again clears it.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';

import { NO_LABEL, YES_LABEL } from '../evaluation-texts';
import { ChoiceGroup } from './choice-group';

type YesNo = 'yes' | 'no';

type YesNoOption = { readonly value: YesNo; readonly label: string };

export type YesNoLabels = { readonly yes: string; readonly no: string };

const DEFAULT_LABELS: YesNoLabels = { yes: YES_LABEL, no: NO_LABEL };

const optionsOf = (labels: YesNoLabels): readonly [YesNoOption, YesNoOption] => [
  { value: 'yes', label: labels.yes },
  { value: 'no', label: labels.no },
];

export type YesNoGroupProps = {
  readonly label: string;
  // Texto de cada opción; por defecto «Sí» y «No».
  readonly optionLabels?: YesNoLabels;
  readonly value: boolean | null;
  readonly onChange: (value: boolean) => void;
  readonly error?: string;
  readonly focusSignal?: number;
  readonly shouldFocus?: boolean;
  readonly testID: string;
};

const choiceOf = (value: boolean | null): YesNo | null =>
  value === null ? null : value ? 'yes' : 'no';

export const YesNoGroup = ({
  label,
  optionLabels,
  value,
  onChange,
  error,
  focusSignal,
  shouldFocus,
  testID,
}: YesNoGroupProps): ReactElement => (
  <ChoiceGroup<YesNo>
    label={label}
    options={optionsOf(optionLabels ?? DEFAULT_LABELS)}
    value={choiceOf(value)}
    onChange={(choice) => onChange(choice === 'yes')}
    horizontal={optionLabels === undefined}
    error={error}
    focusSignal={focusSignal}
    shouldFocus={shouldFocus}
    testID={testID}
  />
);
