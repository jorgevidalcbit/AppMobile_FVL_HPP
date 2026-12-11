/**
 * Tests that the texts of P-03 say what the rules engine says: the name of each field and the label
 * of each option are compared with the JSON of the rules, so a change in the rules cannot leave a
 * screen saying something else (HU-03, D3-05). The texts of the app that the engine does not give
 * (ceilings, unreadable numbers, save errors) are checked for what they must say.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import rules from '../../../../src/core/motor/engine/reglas/reglas_hpp.json';
import { errorMessage } from '../../../../src/core/errors/error-catalog';
import { createAppError } from '../../../../src/core/errors/app-error';
import {
  BLEEDING_METHODS,
  BLEEDING_TIMES,
  CAPILLARY_REFILLS,
  CONSCIOUSNESS_LEVELS,
  ENGINE_KEY,
  engineDataOfDraft,
  EVALUATION_CEILINGS,
  HEMOGLOBIN_STATES,
  SKIN_COLORS,
  type EvaluationField,
} from '../../../../src/features/atencion/domain';
import {
  BLEEDING_TIME_LABELS,
  CAPILLARY_REFILL_LABELS,
  ceilingMessage,
  CONSCIOUSNESS_LABELS,
  EVALUATION_TEXTS,
  FIELD_ACCESSIBILITY_LABELS,
  FIELD_LABELS,
  FIELD_NAMES,
  HEMOGLOBIN_STATE_LABELS,
  METHOD_LABELS,
  METHOD_OPTION_LABELS,
  NO_LABEL,
  saveErrorMessage,
  SHOCK_INDEX_REFERENCE_LABEL,
  SKIN_COLOR_LABELS,
  unreadableMessage,
  UTERINE_TONE_NO_LABEL,
  UTERINE_TONE_YES_LABEL,
  YES_LABEL,
} from '../../../../src/features/evaluacion/presentation/evaluation-texts';
import { completeDraft } from '../../../support/measurement-fixtures';

type Option = { valor: string | number | boolean; etiqueta: string };
type Field = { clave: string; nombre: string; valores?: Option[] };
type Screen = { id: string; campos: Field[] };

const p03 = (): Field[] => {
  const screen = (rules.pantallas as Screen[]).find((item) => item.id === 'P-03');
  if (!screen) {
    throw new Error('P-03 is not in the rules');
  }
  return screen.campos;
};

const fieldOf = (field: EvaluationField): Field => {
  const found = p03().find((item) => item.clave === ENGINE_KEY[field]);
  if (!found) {
    throw new Error(`${field} is not a P-03 field`);
  }
  return found;
};

// La etiqueta que el motor da a la opción de la app: se llega a ella por el valor que la app le manda.
const engineLabel = (field: EvaluationField, draftValue: object): string => {
  const sent = engineDataOfDraft(completeDraft(draftValue))[ENGINE_KEY[field]];
  const option = fieldOf(field).valores?.find((item) => item.valor === sent);
  if (!option) {
    throw new Error(`The engine has no option ${String(sent)} for ${field}`);
  }
  return option.etiqueta;
};

describe('names of the fields', () => {
  it.each(Object.keys(FIELD_NAMES))('%s is named as the engine names it', (field) => {
    expect(FIELD_NAMES[field as EvaluationField]).toBe(fieldOf(field as EvaluationField).nombre);
  });
});

describe('labels of the fields on screen (HUHPP_003)', () => {
  it('are the names of the engine, except the three vital signs that the document names in full', () => {
    expect(FIELD_LABELS.systolic).toBe('Presión arterial sistólica (TAS)');
    expect(FIELD_LABELS.diastolic).toBe('Presión arterial diastólica (TAD)');
    expect(FIELD_LABELS.heartRate).toBe('Frecuencia cardíaca (FC)');
    const same = (Object.keys(FIELD_NAMES) as EvaluationField[]).filter(
      (field) => !['systolic', 'diastolic', 'heartRate'].includes(field),
    );
    for (const field of same) {
      expect(FIELD_LABELS[field]).toBe(FIELD_NAMES[field]);
    }
  });

  it('keep the acronym of the engine between parentheses, so both name the same field', () => {
    for (const field of ['systolic', 'diastolic', 'heartRate'] as const) {
      expect(FIELD_LABELS[field].endsWith(`(${FIELD_NAMES[field]})`)).toBe(true);
    }
  });
});

describe('labels of the options', () => {
  it.each(BLEEDING_METHODS.map((value) => [value]))(
    'the option of method %s starts with the label of the engine',
    (value) => {
      expect(METHOD_OPTION_LABELS[value].startsWith(METHOD_LABELS[value])).toBe(true);
    },
  );

  it('says the capacity and the graduation of the graduated bag, with «mL»', () => {
    expect(METHOD_OPTION_LABELS.GRADUATED_BAG).toBe(
      'Bolsa graduada (1,5 litros con graduación cada 100 mL)',
    );
    expect(METHOD_OPTION_LABELS.COMPRESS_WEIGHT).toBe('Peso de compresas');
    expect(METHOD_OPTION_LABELS.VISUAL_ESTIMATE).toBe('Estimación visual');
  });

  it('tells when to choose each option of the abnormal uterine tone', () => {
    expect(UTERINE_TONE_YES_LABEL).toBe('Seleccione "Sí" si el útero está blando o atónico');
    expect(UTERINE_TONE_NO_LABEL).toBe('Seleccione "No" si el útero está firme');
  });

  it.each(BLEEDING_METHODS.map((value) => [value]))('method %s', (value) => {
    expect(METHOD_LABELS[value]).toBe(engineLabel('method', { method: value }));
  });

  it.each(BLEEDING_TIMES.map((value) => [value]))('bleeding time %s', (value) => {
    expect(BLEEDING_TIME_LABELS[value]).toBe(engineLabel('bleedingTime', { bleedingTime: value }));
  });

  it.each(CONSCIOUSNESS_LEVELS.map((value) => [value]))('consciousness %s', (value) => {
    expect(CONSCIOUSNESS_LABELS[value]).toBe(
      engineLabel('consciousness', { consciousness: value }),
    );
  });

  it.each(SKIN_COLORS.map((value) => [value]))('skin color %s', (value) => {
    expect(SKIN_COLOR_LABELS[value]).toBe(engineLabel('skinColor', { skinColor: value }));
  });

  it.each(CAPILLARY_REFILLS.map((value) => [value]))('capillary refill %s', (value) => {
    expect(CAPILLARY_REFILL_LABELS[value]).toBe(
      engineLabel('capillaryRefill', { capillaryRefill: value }),
    );
  });

  it.each(HEMOGLOBIN_STATES.map((value) => [value]))('hemoglobin state %s', (value) => {
    // El estado manual llega al motor tal cual si no hay valor exacto.
    expect(HEMOGLOBIN_STATE_LABELS[value]).toBe(
      engineLabel('hemoglobinState', { hemoglobinState: value, hemoglobinTenthsGdl: null }),
    );
  });

  it('says «Sí» and «No» as the engine does', () => {
    const labels = fieldOf('abnormalUterineTone').valores?.map((option) => option.etiqueta);
    expect(labels).toEqual([YES_LABEL, NO_LABEL]);
    expect(fieldOf('collapseOrCoagulopathy').valores?.map((option) => option.etiqueta)).toEqual([
      YES_LABEL,
      NO_LABEL,
    ]);
  });
});

describe('spoken names of the numeric fields', () => {
  it('say the full unit, not its symbol', () => {
    expect(FIELD_ACCESSIBILITY_LABELS.bleedingMl).toMatch(/mililitros/);
    expect(FIELD_ACCESSIBILITY_LABELS.systolic).toMatch(/milímetros de mercurio/);
    expect(FIELD_ACCESSIBILITY_LABELS.diastolic).toMatch(/milímetros de mercurio/);
    expect(FIELD_ACCESSIBILITY_LABELS.heartRate).toMatch(/latidos por minuto/);
    expect(FIELD_ACCESSIBILITY_LABELS.temperatureTenthsC).toMatch(/grados Celsius/);
    expect(FIELD_ACCESSIBILITY_LABELS.hemoglobinTenthsGdl).toMatch(/gramos por decilitro/);
  });
});

describe('ceilingMessage', () => {
  it('says which field, which direction and which limit in the unit the person sees', () => {
    expect(ceilingMessage({ field: 'heartRate', limit: 'max', bound: 300, unit: 'lpm' })).toBe(
      'El valor de FC no puede ser mayor que 300 lpm.',
    );
    const temperature = {
      field: 'temperatureTenthsC',
      limit: 'min',
      bound: 25,
      unit: '°C',
    } as const;
    expect(ceilingMessage(temperature)).toBe(
      'El valor de temperatura no puede ser menor que 25 °C.',
    );
  });

  it('names each ceiling field of the domain', () => {
    for (const [field, ceiling] of Object.entries(EVALUATION_CEILINGS)) {
      const text = ceilingMessage({
        field: field as keyof typeof EVALUATION_CEILINGS,
        limit: 'max',
        bound: 1,
        unit: ceiling.unit,
      });
      expect(text).toMatch(/^El valor de \S+/);
      expect(text).not.toMatch(/undefined/);
    }
  });
});

describe('unreadableMessage', () => {
  it('asks for a whole number or for at most one decimal', () => {
    expect(unreadableMessage('bleedingMl', false)).toBe(
      'Escriba volumen de sangrado como número entero.',
    );
    expect(unreadableMessage('hemoglobinTenthsGdl', true)).toBe(
      'Escriba hemoglobina como número con un decimal como máximo.',
    );
  });
});

describe('saveErrorMessage', () => {
  it('tells a full disk apart because the person can fix it', () => {
    const full = createAppError('storage-full', 'disk full');
    expect(saveErrorMessage(full)).toBe(errorMessage('N-27'));
  });

  it('uses the general text for any other failure', () => {
    expect(saveErrorMessage(createAppError('storage', 'boom'))).toBe(EVALUATION_TEXTS.saveError);
    expect(saveErrorMessage(new Error('boom'))).toBe(EVALUATION_TEXTS.saveError);
    expect(saveErrorMessage('boom')).toBe(EVALUATION_TEXTS.saveError);
  });
});

describe('texts that must not name the patient', () => {
  it('has none of the patient data fields', () => {
    const all = JSON.stringify(EVALUATION_TEXTS);
    expect(all).not.toMatch(/nombre de la paciente|documento|cédula/i);
  });
});

describe('SHOCK_INDEX_REFERENCE_LABEL', () => {
  it('says the four stages of the picture of HUHPP_003 with their cuts', () => {
    for (const part of [
      'Estadio I: menor a 0,9',
      'Estadio II: de 1 a 1,4',
      'Estadio III: mayor a 1,4',
      'Estadio IV: colapso',
    ]) {
      expect(SHOCK_INDEX_REFERENCE_LABEL).toContain(part);
    }
  });
});
