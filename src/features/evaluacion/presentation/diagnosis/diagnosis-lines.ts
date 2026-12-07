/**
 * What P-05 says and offers for a diagnosis, as pure code so a test reads it without rendering
 * anything (HU-04). The result and its criterion come from the service; here there is only text and
 * the rule of which actions are offered: A offers «Ver severidad»; B offers «Reevaluar» and «Cerrar
 * atención»; with no result only «Evaluación clínica»; a closed attention offers nothing that
 * changes it (D4-09).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { formatVisitClock, type Diagnosis, type DiagnosisView } from '../../../atencion';
import { DIAGNOSIS_TEXTS } from './diagnosis-texts';

export const titleOf = (diagnosis: Diagnosis): string =>
  diagnosis.result === 'CONFIRMED' ? DIAGNOSIS_TEXTS.confirmedTitle : DIAGNOSIS_TEXTS.notMetTitle;

// El criterio que confirmó; nulo con «No cumple».
export const criterionTextOf = (diagnosis: Diagnosis): string | null => {
  if (diagnosis.result !== 'CONFIRMED') {
    return null;
  }
  return diagnosis.criterion === 'B'
    ? DIAGNOSIS_TEXTS.criterionB(diagnosis.signs.join(', '))
    : DIAGNOSIS_TEXTS.criterionA;
};

// La hora de la primera confirmación, `hh:mm` en la hora local de esa medición; nula sin ella.
export const confirmedAtTextOf = (diagnosis: Diagnosis): string | null =>
  diagnosis.confirmedAt === null || diagnosis.confirmedOffsetMin === null
    ? null
    : DIAGNOSIS_TEXTS.confirmedAt(
        formatVisitClock(diagnosis.confirmedAt, diagnosis.confirmedOffsetMin),
      );

export type DiagnosisActions = {
  readonly evaluate: boolean;
  readonly viewSeverity: boolean;
  readonly reevaluate: boolean;
  readonly close: boolean;
};

export const actionsOf = ({ diagnosis, open }: DiagnosisView): DiagnosisActions => ({
  evaluate: open && diagnosis === null,
  viewSeverity: open && diagnosis?.result === 'CONFIRMED',
  reevaluate: open && diagnosis?.result === 'NOT_MET',
  close: open && diagnosis?.result === 'NOT_MET',
});
