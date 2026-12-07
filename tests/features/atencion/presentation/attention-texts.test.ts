/**
 * Tests for the texts of the attention flow: MSG-01 word for word, the lane action labels and the
 * message of a failed save.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { createAppError } from '../../../../src/core/errors/app-error';
import { errorMessage } from '../../../../src/core/errors/error-catalog';
import { LANE_ACTIONS } from '../../../../src/features/atencion/domain';
import {
  ATTENTION_TEXTS,
  LANE_ACTION_LABELS,
  LEVEL_REQUIRED_MESSAGE,
  saveErrorMessage,
} from '../../../../src/features/atencion/presentation/attention-texts';

describe('MSG-01', () => {
  it('says exactly what the story says (CA-01.2)', () => {
    expect(LEVEL_REQUIRED_MESSAGE).toBe(
      'Seleccione el nivel de complejidad del hospital para continuar.',
    );
  });
});

describe('LANE_ACTION_LABELS', () => {
  it('has a label for every action of the lane', () => {
    for (const action of LANE_ACTIONS) {
      expect(LANE_ACTION_LABELS[action]).toBeTruthy();
    }
  });

  it('names the arterial gases as the story does (CA-01.4)', () => {
    expect(LANE_ACTION_LABELS['arterial-gases']).toBe('Gases arteriales');
  });

  it('has different labels', () => {
    expect(new Set(Object.values(LANE_ACTION_LABELS)).size).toBe(LANE_ACTIONS.length);
  });
});

describe('saveErrorMessage', () => {
  it('tells a full disk apart, because the user can act on it', () => {
    expect(saveErrorMessage(createAppError('storage-full', 'x'))).toBe(errorMessage('N-27'));
  });

  it.each([
    createAppError('storage', 'x'),
    createAppError('invalid-input', 'x'),
    new Error('anything'),
    'text',
    null,
  ])('uses the general message for %p', (error) => {
    expect(saveErrorMessage(error)).toBe(errorMessage('N-26'));
  });

  it('never repeats what the engine said, which may quote clinical data', () => {
    expect(saveErrorMessage(new Error('INSERT INTO event_start VALUES (...)'))).not.toMatch(
      /INSERT/,
    );
  });
});

describe('ATTENTION_TEXTS', () => {
  it('says the visit date and time label with its value', () => {
    expect(ATTENTION_TEXTS.visitDateTimeLabel('03/12/2026 22:15')).toBe(
      'Fecha y hora de la visita: 03/12/2026 22:15',
    );
  });

  it('asks for no data of the patient', () => {
    for (const value of Object.values(ATTENTION_TEXTS)) {
      const text =
        typeof value === 'function' ? (value as unknown as (arg: string) => string)('x') : value;
      expect(text).not.toMatch(/nombre de la paciente|documento|tel[eé]fono|c[eé]dula/i);
    }
  });
});
