/**
 * Sí / No of P-03 (abnormal uterine tone, collapse or coagulopathy): a `ChoiceGroup` with the two
 * options side by side. The value can stay unanswered: touching the chosen option again clears it.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';

import { NO_LABEL, YES_LABEL } from '../evaluation-texts';
import { ChoiceGroup } from './choice-group';

type YesNo = 'yes' | 'no';

const OPTIONS = [
  { value: 'yes', label: YES_LABEL },
  { value: 'no', label: NO_LABEL },
] as const;

export type YesNoGroupProps = {
  readonly label: string;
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
  value,
  onChange,
  error,
  focusSignal,
  shouldFocus,
  testID,
}: YesNoGroupProps): ReactElement => (
  <ChoiceGroup<YesNo>
    label={label}
    options={OPTIONS}
    value={choiceOf(value)}
    onChange={(choice) => onChange(choice === 'yes')}
    horizontal
    error={error}
    focusSignal={focusSignal}
    shouldFocus={shouldFocus}
    testID={testID}
  />
);
