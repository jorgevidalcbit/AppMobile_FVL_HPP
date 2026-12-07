/**
 * Turns what the review found into what P-03 shows: one message under each field with a problem and
 * the focus on the first of them (CA-03.3 to CA-03.6, CA-03.13). Pure code. The messages of the
 * engine (MSG-02, MSG-05) are shown by the screen as they come; here each field only gets a short
 * mark of what is wrong with it.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  ENGINE_KEY,
  type EvaluationField,
  type EvaluationIssues,
  type EvaluationRangeWarning,
  type RangeConfirmations,
} from '../../atencion';
import { FIELD_OF_TEXT, TEXT_FIELD_KIND, type TextFieldName } from './evaluation-form';
import { ceilingMessage, EVALUATION_TEXTS, unreadableMessage } from './evaluation-texts';

export type FieldErrors = Readonly<Partial<Record<EvaluationField, string>>>;

// Problemas de la revisión por campo. Un techo manda sobre lo demás: es lo único que no se puede confirmar.
export const errorsOfIssues = (issues: EvaluationIssues): FieldErrors => {
  const errors: Partial<Record<EvaluationField, string>> = {};
  for (const field of issues.missing) {
    errors[field] = EVALUATION_TEXTS.requiredField;
  }
  if (issues.crossError) {
    errors.systolic ??= EVALUATION_TEXTS.crossField;
    errors.diastolic ??= EVALUATION_TEXTS.crossField;
  }
  for (const field of issues.typeErrors) {
    errors[field] = EVALUATION_TEXTS.typeField;
  }
  for (const ceiling of issues.ceilings) {
    errors[ceiling.field] = ceilingMessage(ceiling);
  }
  return errors;
};

// Campos con texto que no es número: se avisa en el campo antes de llamar a las reglas.
export const errorsOfUnreadable = (names: readonly TextFieldName[]): FieldErrors => {
  const errors: Partial<Record<EvaluationField, string>> = {};
  for (const name of names) {
    const field = FIELD_OF_TEXT[name];
    errors[field] = unreadableMessage(field, TEXT_FIELD_KIND[name] === 'tenths');
  }
  return errors;
};

// Campos que tienen un aviso de rango pendiente (para llevar el foco al corregir).
export const fieldsOfWarnings = (
  warnings: readonly EvaluationRangeWarning[],
): readonly EvaluationField[] => warnings.map((warning) => warning.field);

// «Confirmar» ante MSG-04: se guarda el valor confirmado de cada campo, con la clave del motor.
export const withConfirmations = (
  confirmations: RangeConfirmations,
  warnings: readonly EvaluationRangeWarning[],
): RangeConfirmations => {
  const next: Record<string, string | number | boolean | null> = { ...confirmations };
  for (const warning of warnings) {
    next[ENGINE_KEY[warning.field]] = warning.value;
  }
  return next;
};
