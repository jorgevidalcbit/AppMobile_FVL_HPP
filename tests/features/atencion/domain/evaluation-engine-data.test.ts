/**
 * Tests for the bridge between the evaluation of the app and the data of the rules engine (D3-05):
 * every key and every option exists in the engine's P-03 definition, nothing is left behind from one
 * measurement to the next, and the hemoglobin that reaches the engine is the effective one (D3-14).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import rules from '../../../../src/core/motor/engine/reglas/reglas_hpp.json';
import {
  ENGINE_KEY,
  fieldOfEngineKey,
  BLEEDING_METHODS,
  BLEEDING_TIMES,
  CAPILLARY_REFILLS,
  CONSCIOUSNESS_LEVELS,
  draftOfMeasurement,
  EMPTY_DRAFT,
  engineDataOfDraft,
  engineDataOfMeasurement,
  HEMOGLOBIN_STATES,
  SKIN_COLORS,
} from '../../../../src/features/atencion/domain';
import { completeDraftArbitrary } from '../../../support/measurement-arbitraries';
import { completeDraft, measurementFor, minimalDraft } from '../../../support/measurement-fixtures';

type Field = { clave: string; valores?: { valor: string | number | boolean }[] };
type Screen = { id: string; campos: Field[] };

const p03Fields = (): Field[] => {
  const screen = (rules.pantallas as Screen[]).find((item) => item.id === 'P-03');
  if (!screen) {
    throw new Error('P-03 is not in the rules');
  }
  return screen.campos;
};

const optionsOf = (key: string): (string | number | boolean)[] =>
  (p03Fields().find((field) => field.clave === key)?.valores ?? []).map((option) => option.valor);

describe('ENGINE_KEY', () => {
  it('is one key per P-03 field of the engine, none left over and none missing', () => {
    expect(Object.values(ENGINE_KEY).sort()).toEqual(
      p03Fields()
        .map((field) => field.clave)
        .sort(),
    );
  });

  it('finds the field of the app again from each key of the engine', () => {
    for (const [field, key] of Object.entries(ENGINE_KEY)) {
      expect(fieldOfEngineKey(key)).toBe(field);
    }
    expect(fieldOfEngineKey('peso')).toBeNull();
  });
});

describe('engineDataOfDraft', () => {
  it('gives exactly the keys of the P-03 fields of the engine', () => {
    expect(Object.keys(engineDataOfDraft(completeDraft())).sort()).toEqual(
      p03Fields()
        .map((field) => field.clave)
        .sort(),
    );
  });

  it('gives every key as null for an empty draft: nothing stays behind from a previous measurement', () => {
    const data = engineDataOfDraft(EMPTY_DRAFT);
    expect(Object.values(data).every((value) => value === null)).toBe(true);
    expect(Object.keys(data)).toHaveLength(p03Fields().length);
  });

  it('maps the values of the contract case medicion_200', () => {
    expect(engineDataOfDraft(completeDraft())).toEqual({
      volumen_sangrado: 600,
      metodo_medicion: 'bolsa_graduada',
      tiempo_sangrado: 'menos_2h',
      tono_uterino_anormal: false,
      tas: 100,
      tad: 60,
      fc: 110,
      temperatura: 36.5,
      estado_conciencia: 'normal',
      color_piel: 'normal',
      llenado_capilar: 'menor_igual_3s',
      hb_menor_10: 'menor_10',
      hb_valor: 9.5,
      colapso_cv_coagulopatia: false,
    });
  });

  it('maps only the required fields and leaves the rest null', () => {
    const data = engineDataOfDraft(minimalDraft());
    expect(data.volumen_sangrado).toBe(0);
    expect(data.tiempo_sangrado).toBe('2h_o_mas');
    expect(data.tas).toBe(90);
    expect(data.metodo_medicion).toBeNull();
    expect(data.temperatura).toBeNull();
    expect(data.hb_valor).toBeNull();
  });

  it('turns tenths into the decimal that is written (367 is 36.7, not 36.699999)', () => {
    for (let tenths = 250; tenths <= 450; tenths += 1) {
      const data = engineDataOfDraft(completeDraft({ temperatureTenthsC: tenths }));
      expect(data.temperatura).toBe(Number((tenths / 10).toFixed(1)));
    }
  });

  it('sends the effective hemoglobin box, not the manual one (D3-14)', () => {
    expect(
      engineDataOfDraft(
        completeDraft({ hemoglobinState: 'NOT_AVAILABLE', hemoglobinTenthsGdl: 120 }),
      ).hb_menor_10,
    ).toBeNull();
    expect(
      engineDataOfDraft(completeDraft({ hemoglobinState: null, hemoglobinTenthsGdl: 95 }))
        .hb_menor_10,
    ).toBe('menor_10');
    expect(
      engineDataOfDraft(
        completeDraft({ hemoglobinState: 'NOT_AVAILABLE', hemoglobinTenthsGdl: null }),
      ).hb_menor_10,
    ).toBe('no_disponible');
  });
});

describe('the options of the app and of the engine are the same set', () => {
  it.each([
    ['metodo_medicion', 'method', BLEEDING_METHODS],
    ['tiempo_sangrado', 'bleedingTime', BLEEDING_TIMES],
    ['estado_conciencia', 'consciousness', CONSCIOUSNESS_LEVELS],
    ['color_piel', 'skinColor', SKIN_COLORS],
    ['llenado_capilar', 'capillaryRefill', CAPILLARY_REFILLS],
    ['hb_menor_10', 'hemoglobinState', HEMOGLOBIN_STATES],
  ] as const)('%s', (key, field, appOptions) => {
    const mapped = appOptions.map((option) => {
      const draft = completeDraft({
        [field]: option,
        // Con un valor exacto la casilla de hemoglobina la decide el valor.
        hemoglobinTenthsGdl: null,
      } as never);
      return engineDataOfDraft(draft)[key];
    });
    expect([...mapped].sort()).toEqual([...optionsOf(key)].map(String).sort());
  });
});

describe('engineDataOfMeasurement', () => {
  it('gives the same data as the draft it came from', () => {
    const draft = completeDraft({ temperatureTenthsC: 372, hemoglobinTenthsGdl: 87 });
    expect(engineDataOfMeasurement(measurementFor({ draft }))).toEqual(engineDataOfDraft(draft));
  });

  it('rebuilds the draft of a saved measurement', () => {
    const event = measurementFor({ draft: completeDraft({ method: null, consciousness: null }) });
    expect(draftOfMeasurement(event)).toEqual(completeDraft({ method: null, consciousness: null }));
  });
});

describe('P33: a saved measurement gives back the data it was confirmed with', () => {
  it('keeps the engine data of the draft, whatever the draft', () => {
    fc.assert(
      fc.property(completeDraftArbitrary, (typed) => {
        const event = measurementFor({ draft: typed });
        expect(engineDataOfMeasurement(event)).toEqual(engineDataOfDraft(typed));
      }),
    );
  });
});
