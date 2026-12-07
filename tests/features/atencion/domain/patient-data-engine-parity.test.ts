/**
 * Parity of P-02 «Datos de la paciente» with the P-02 definition of the rules engine (HU-03, P37): the
 * expected range of the weight and of the age that the app warns about (MSG-04) are the ones in the
 * rules JSON, the names of the fields are the same, and the texts of MSG-02, MSG-03 and MSG-04 are
 * the engine's. A change in the rules cannot leave P-02 warning about another range or saying
 * something else.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import rules from '../../../../src/core/motor/engine/reglas/reglas_hpp.json';
import {
  AGE_MAX_YEARS,
  AGE_MIN_YEARS,
  validatePatientData,
  WEIGHT_MAX_TENTHS,
  WEIGHT_MIN_TENTHS,
  type LocalDate,
} from '../../../../src/features/atencion/domain';
import {
  BIRTH_DATE_FUTURE_MESSAGE,
  BIRTH_DATE_REQUIRED_MESSAGE,
  rangeWarningMessage,
} from '../../../../src/features/atencion/presentation/patient-texts';

type Field = {
  clave: string;
  nombre: string;
  min?: number;
  max?: number;
  unidad?: string;
  rangoDerivada?: { min: number; max: number; unidad: string };
};
type Screen = { id: string; campos: Field[] };

const p02 = (key: string): Field => {
  const screen = (rules.pantallas as Screen[]).find((item) => item.id === 'P-02');
  const field = screen?.campos.find((item) => item.clave === key);
  if (!field) {
    throw new Error(`${key} is not a P-02 field`);
  }
  return field;
};

const message = (id: 'MSG-02' | 'MSG-03' | 'MSG-04'): string =>
  (rules.mensajes as Record<string, { texto: string }>)[id]!.texto;

const VISIT: LocalDate = { year: 2026, month: 12, day: 3 };
const CONTEXT = { today: VISIT, visitDate: VISIT };

const adult = { day: '15', month: '03', year: '1995' };
const child = { day: '15', month: '03', year: '2020' };

describe('P-02 against the rules engine (P37)', () => {
  it('warns about the weight outside the range of the engine, in the unit of the engine', () => {
    const weight = p02('peso');
    expect(WEIGHT_MIN_TENTHS).toBe((weight.min ?? 0) * 10);
    expect(WEIGHT_MAX_TENTHS).toBe((weight.max ?? 0) * 10);
    const result = validatePatientData({ birthDate: adult, weight: '250' }, CONTEXT);
    expect(result.ok && result.warnings.map((warning) => warning.unit)).toEqual([weight.unidad]);
  });

  it('warns about the age outside the range of the engine, in the unit of the engine', () => {
    const range = p02('fecha_nacimiento').rangoDerivada;
    expect(AGE_MIN_YEARS).toBe(range?.min);
    expect(AGE_MAX_YEARS).toBe(range?.max);
    const result = validatePatientData({ birthDate: child, weight: '' }, CONTEXT);
    expect(result.ok && result.warnings.map((warning) => warning.unit)).toEqual([range?.unidad]);
  });

  it('does not warn inside the ranges of the engine, at the limits included', () => {
    const weight = p02('peso');
    for (const kilos of [weight.min, weight.max]) {
      const result = validatePatientData({ birthDate: adult, weight: String(kilos) }, CONTEXT);
      expect(result.ok && result.warnings).toEqual([]);
    }
  });

  it('names the fields as the engine names them', () => {
    expect(p02('fecha_nacimiento').nombre).toBe('Fecha de nacimiento');
    expect(p02('peso').nombre).toBe('Peso');
  });

  it('says MSG-02 and MSG-03 with the text of the engine', () => {
    expect(BIRTH_DATE_REQUIRED_MESSAGE).toBe(
      message('MSG-02').replace('{campos}', p02('fecha_nacimiento').nombre),
    );
    expect(BIRTH_DATE_FUTURE_MESSAGE).toBe(message('MSG-03'));
  });

  it('says MSG-04 with the template of the engine', () => {
    const text = rangeWarningMessage({
      field: 'WEIGHT_KG',
      value: '250,0',
      unit: 'kg',
      min: '30,0',
      max: '200,0',
    });
    expect(text).toBe(
      message('MSG-04')
        .replace('{valor}', '250,0')
        .replace('{unidad}', 'kg')
        .replace('{min}', '30,0')
        .replace('{max}', '200,0'),
    );
  });
});
