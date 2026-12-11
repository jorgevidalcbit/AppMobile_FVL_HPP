/**
 * Tests that the texts of P-05 say what the rules engine says (HU-04): the confirmation of the
 * closing (MSG-31) is compared with the JSON of the rules, so a change in the rules cannot leave the
 * dialog asking something else; the notices MSG-08, MSG-09 and MSG-34 are not copied in the app at
 * all (they come from the engine). The texts of the app that the engine does not give are checked
 * for what they must say.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import rules from '../../../../src/core/motor/engine/reglas/reglas_hpp.json';
import { createAppError } from '../../../../src/core/errors/app-error';
import { errorMessage } from '../../../../src/core/errors/error-catalog';
import {
  closeErrorMessage,
  DIAGNOSIS_TEXTS,
} from '../../../../src/features/evaluacion/presentation/diagnosis/diagnosis-texts';

type Message = { texto: string; respuesta: string };

const message = (id: string): Message =>
  (rules.mensajes as unknown as Record<string, Message>)[id]!;

describe('MSG-31 · confirmation of the closing', () => {
  it('asks what the rules ask', () => {
    expect(DIAGNOSIS_TEXTS.confirmClose).toBe(message('MSG-31').texto);
  });

  it('has the buttons «Cerrar» and «Cancelar» that the rules name', () => {
    const answer = message('MSG-31').respuesta;
    expect(answer).toContain(`«${DIAGNOSIS_TEXTS.close}»`);
    expect(answer).toContain(`«${DIAGNOSIS_TEXTS.cancel}»`);
  });

  it('is the confirmation of P-05 in the rules', () => {
    expect(
      (rules.mensajes as unknown as Record<string, { pantalla: string }>)['MSG-31']?.pantalla,
    ).toContain('P-05');
  });
});

describe('the actions of P-05 are the ones the rules name', () => {
  it('names «Ver severidad» as the answer to MSG-08', () => {
    expect(message('MSG-08').respuesta).toContain(`«${DIAGNOSIS_TEXTS.viewSeverity}»`);
  });

  it('names «Reevaluar» and «Cerrar atención» as the answer to MSG-09', () => {
    const answer = message('MSG-09').respuesta;
    expect(answer).toContain(`«${DIAGNOSIS_TEXTS.reevaluate}»`);
    expect(answer).toContain(`«${DIAGNOSIS_TEXTS.closeAttention}»`);
  });
});

describe('the own texts of P-05', () => {
  it('says the criteria with their thresholds', () => {
    expect(DIAGNOSIS_TEXTS.criterionA).toBe(
      'Criterio A: volumen de 500 mL o más con tiempo de sangrado menor de 2 horas.',
    );
    expect(DIAGNOSIS_TEXTS.criterionB('TAS <100, FC >100')).toBe(
      'Criterio B: volumen de 300 mL o más con al menos un signo anormal: TAS <100, FC >100.',
    );
  });

  it('says the thresholds of the criteria that the rules hold', () => {
    const values = (rules.parametros as unknown as { valores: Record<string, { valor: number }> })
      .valores;
    expect(DIAGNOSIS_TEXTS.criterionA).toContain(
      `${values['vol_criterio_a']!.valor.toString()} mL`,
    );
    expect(DIAGNOSIS_TEXTS.criterionB('x')).toContain(
      `${values['vol_criterio_b']!.valor.toString()} mL`,
    );
  });

  it('says the title of each result', () => {
    expect(DIAGNOSIS_TEXTS.confirmedTitle).toBe('Hemorragia confirmada');
    expect(DIAGNOSIS_TEXTS.notMetTitle).toBe('No cumple con la definición');
  });

  it('says the way back to the summary', () => {
    expect(DIAGNOSIS_TEXTS.backToSummary).toBe('Volver al resumen');
  });

  it('says the confirmation time', () => {
    expect(DIAGNOSIS_TEXTS.confirmedAt('22:30')).toBe('Hora de confirmación: 22:30');
  });

  it('names no patient', () => {
    const everything = JSON.stringify(
      Object.values(DIAGNOSIS_TEXTS).map((text) => (typeof text === 'function' ? text('x') : text)),
    );
    expect(everything).not.toMatch(/paciente [A-ZÁÉÍÓÚ]/);
  });
});

describe('closeErrorMessage', () => {
  it('says that the disk is full when it is', () => {
    expect(closeErrorMessage(createAppError('storage-full', 'lleno'))).toBe(errorMessage('N-27'));
  });

  it('gives the general text for any other failure', () => {
    expect(closeErrorMessage(createAppError('storage', 'x'))).toBe(DIAGNOSIS_TEXTS.closeError);
    expect(closeErrorMessage(new Error('x'))).toBe(DIAGNOSIS_TEXTS.closeError);
    expect(closeErrorMessage('x')).toBe(DIAGNOSIS_TEXTS.closeError);
  });
});
