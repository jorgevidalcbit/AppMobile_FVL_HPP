/**
 * Tests for how what the review found becomes what P-03 shows: one short mark under each field with a
 * problem, a ceiling over everything else, the unreadable texts and the confirmations that MSG-04
 * leaves behind (CA-03.3 to CA-03.6, CA-03.13).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { ENGINE_KEY, type EvaluationIssues } from '../../../../src/features/atencion';
import {
  errorsOfIssues,
  errorsOfUnreadable,
  fieldsOfWarnings,
  withConfirmations,
} from '../../../../src/features/evaluacion/presentation/evaluation-issues';
import {
  ceilingMessage,
  EVALUATION_TEXTS,
  unreadableMessage,
} from '../../../../src/features/evaluacion/presentation/evaluation-texts';

const issues = (overrides: Partial<EvaluationIssues> = {}): EvaluationIssues => ({
  missing: [],
  crossError: false,
  typeErrors: [],
  ceilings: [],
  rangeWarnings: [],
  messages: [],
  ...overrides,
});

describe('errorsOfIssues', () => {
  it('gives nothing when the review found nothing', () => {
    expect(errorsOfIssues(issues())).toEqual({});
  });

  it('marks each missing field as required', () => {
    expect(errorsOfIssues(issues({ missing: ['bleedingMl', 'heartRate'] }))).toEqual({
      bleedingMl: EVALUATION_TEXTS.requiredField,
      heartRate: EVALUATION_TEXTS.requiredField,
    });
  });

  it('marks the TAS and the TAD when the TAD is not below the TAS', () => {
    expect(errorsOfIssues(issues({ crossError: true }))).toEqual({
      systolic: EVALUATION_TEXTS.crossField,
      diastolic: EVALUATION_TEXTS.crossField,
    });
  });

  it('does not hide a missing TAS behind the cross-field mark', () => {
    const errors = errorsOfIssues(issues({ crossError: true, missing: ['systolic'] }));
    expect(errors.systolic).toBe(EVALUATION_TEXTS.requiredField);
    expect(errors.diastolic).toBe(EVALUATION_TEXTS.crossField);
  });

  it('marks the fields that are not of the expected type', () => {
    expect(errorsOfIssues(issues({ typeErrors: ['temperatureTenthsC'] }))).toEqual({
      temperatureTenthsC: EVALUATION_TEXTS.typeField,
    });
  });

  it('puts a ceiling over every other mark of the same field', () => {
    const ceiling = { field: 'heartRate', limit: 'max', bound: 300, unit: 'lpm' } as const;
    const errors = errorsOfIssues(
      issues({ ceilings: [ceiling], typeErrors: ['heartRate'], missing: ['heartRate'] }),
    );
    expect(errors.heartRate).toBe(ceilingMessage(ceiling));
  });
});

describe('errorsOfUnreadable', () => {
  it('marks a whole-number field as needing a whole number', () => {
    expect(errorsOfUnreadable(['systolic'])).toEqual({
      systolic: unreadableMessage('systolic', false),
    });
  });

  it('marks a one-decimal field as needing at most one decimal', () => {
    expect(errorsOfUnreadable(['temperature', 'hemoglobin'])).toEqual({
      temperatureTenthsC: unreadableMessage('temperatureTenthsC', true),
      hemoglobinTenthsGdl: unreadableMessage('hemoglobinTenthsGdl', true),
    });
  });

  it('gives nothing for no field', () => {
    expect(errorsOfUnreadable([])).toEqual({});
  });
});

describe('range warnings', () => {
  const warnings = [
    { field: 'bleedingMl', value: 3500, text: 'El valor 3500 mL está fuera del rango' },
    { field: 'systolic', value: 260, text: 'El valor 260 mmHg está fuera del rango' },
  ] as const;

  it('lists the fields with a pending warning in the order they came', () => {
    expect(fieldsOfWarnings(warnings)).toEqual(['bleedingMl', 'systolic']);
  });

  it('keeps the confirmed value of each field under the key of the engine', () => {
    expect(withConfirmations({}, warnings)).toEqual({
      [ENGINE_KEY.bleedingMl]: 3500,
      [ENGINE_KEY.systolic]: 260,
    });
  });

  it('keeps earlier confirmations and replaces the value of a field confirmed again', () => {
    const before = { [ENGINE_KEY.heartRate]: 250, [ENGINE_KEY.systolic]: 255 };
    const after = withConfirmations(before, warnings);
    expect(after[ENGINE_KEY.heartRate]).toBe(250);
    expect(after[ENGINE_KEY.systolic]).toBe(260);
    expect(before[ENGINE_KEY.systolic]).toBe(255);
  });
});
