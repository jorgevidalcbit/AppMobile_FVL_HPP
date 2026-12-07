/**
 * Bridge between the evaluation of the app and the data of the rules engine (D3-05). The engine
 * keeps its own Spanish keys and option names (`volumen_sangrado`, `menos_2h`…), which are those of
 * the rules JSON; this module is the only place that maps them. Pure code: it returns plain
 * values, so it does not import the engine (`Datos` accepts them as they are).
 *
 * The 14 keys always come out, empty ones as `null`: a measurement replaces the data of the
 * previous one and none of its values can stay behind.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import type { MeasurementEvent } from './clinical-event';
import type { EvaluationDraft, EvaluationField } from './evaluation-draft';
import { hemoglobinStateOf } from './hemoglobin';
import type {
  BleedingMethod,
  BleedingTime,
  CapillaryRefill,
  Consciousness,
  HemoglobinState,
  SkinColor,
} from './measurement-fields';

export type EngineData = Record<string, string | number | boolean | null>;

// Clave del motor de cada campo de la evaluación (la de `pantallas[P-03].campos` de las reglas).
export const ENGINE_KEY: Readonly<Record<EvaluationField, string>> = {
  bleedingMl: 'volumen_sangrado',
  method: 'metodo_medicion',
  bleedingTime: 'tiempo_sangrado',
  abnormalUterineTone: 'tono_uterino_anormal',
  systolic: 'tas',
  diastolic: 'tad',
  heartRate: 'fc',
  temperatureTenthsC: 'temperatura',
  consciousness: 'estado_conciencia',
  skinColor: 'color_piel',
  capillaryRefill: 'llenado_capilar',
  hemoglobinState: 'hb_menor_10',
  hemoglobinTenthsGdl: 'hb_valor',
  collapseOrCoagulopathy: 'colapso_cv_coagulopatia',
};

// El campo de la app que corresponde a una clave del motor; nulo si la clave no es de la evaluación.
export const fieldOfEngineKey = (key: string): EvaluationField | null =>
  (Object.keys(ENGINE_KEY) as EvaluationField[]).find((field) => ENGINE_KEY[field] === key) ?? null;

const METHOD: Readonly<Record<BleedingMethod, string>> = {
  GRADUATED_BAG: 'bolsa_graduada',
  COMPRESS_WEIGHT: 'peso_compresas',
  VISUAL_ESTIMATE: 'estimacion_visual',
};

const BLEEDING_TIME: Readonly<Record<BleedingTime, string>> = {
  LESS_THAN_2H: 'menos_2h',
  TWO_HOURS_OR_MORE: '2h_o_mas',
};

const CONSCIOUSNESS: Readonly<Record<Consciousness, string>> = {
  NORMAL: 'normal',
  AGITATED: 'agitada',
  CONFUSED: 'confusa',
  LETHARGIC: 'letargica',
};

const SKIN_COLOR: Readonly<Record<SkinColor, string>> = {
  NORMAL: 'normal',
  PALE_SWEATY: 'palida_sudorosa',
  CYANOTIC: 'cianotica',
};

const CAPILLARY_REFILL: Readonly<Record<CapillaryRefill, string>> = {
  UP_TO_3S: 'menor_igual_3s',
  OVER_3S: 'mayor_3s',
};

const HEMOGLOBIN_STATE: Readonly<Record<HemoglobinState, string>> = {
  UNDER_10: 'menor_10',
  NOT_AVAILABLE: 'no_disponible',
};

const mapped = <T extends string>(
  table: Readonly<Record<T, string>>,
  value: T | null,
): string | null => (value === null ? null : table[value]);

// Décimas a unidad (367 → 36.7): la división da el decimal más cercano, el mismo que se escribe.
const fromTenths = (tenths: number | null): number | null => (tenths === null ? null : tenths / 10);

export const engineDataOfDraft = (draft: EvaluationDraft): EngineData => ({
  [ENGINE_KEY.bleedingMl]: draft.bleedingMl,
  [ENGINE_KEY.method]: mapped(METHOD, draft.method),
  [ENGINE_KEY.bleedingTime]: mapped(BLEEDING_TIME, draft.bleedingTime),
  [ENGINE_KEY.abnormalUterineTone]: draft.abnormalUterineTone,
  [ENGINE_KEY.systolic]: draft.systolic,
  [ENGINE_KEY.diastolic]: draft.diastolic,
  [ENGINE_KEY.heartRate]: draft.heartRate,
  [ENGINE_KEY.temperatureTenthsC]: fromTenths(draft.temperatureTenthsC),
  [ENGINE_KEY.consciousness]: mapped(CONSCIOUSNESS, draft.consciousness),
  [ENGINE_KEY.skinColor]: mapped(SKIN_COLOR, draft.skinColor),
  [ENGINE_KEY.capillaryRefill]: mapped(CAPILLARY_REFILL, draft.capillaryRefill),
  [ENGINE_KEY.hemoglobinState]: mapped(
    HEMOGLOBIN_STATE,
    hemoglobinStateOf({
      manualState: draft.hemoglobinState,
      tenthsGdl: draft.hemoglobinTenthsGdl,
    }),
  ),
  [ENGINE_KEY.hemoglobinTenthsGdl]: fromTenths(draft.hemoglobinTenthsGdl),
  [ENGINE_KEY.collapseOrCoagulopathy]: draft.collapseOrCoagulopathy,
});

// El borrador que habría dado una medición guardada (su casilla de hemoglobina ya es la efectiva).
export const draftOfMeasurement = (event: MeasurementEvent): EvaluationDraft => ({
  bleedingMl: event.bleedingMl,
  method: event.method,
  bleedingTime: event.bleedingTime,
  abnormalUterineTone: event.abnormalUterineTone,
  systolic: event.systolic,
  diastolic: event.diastolic,
  heartRate: event.heartRate,
  temperatureTenthsC: event.temperatureTenthsC,
  consciousness: event.consciousness,
  skinColor: event.skinColor,
  capillaryRefill: event.capillaryRefill,
  hemoglobinState: event.hemoglobinState,
  hemoglobinTenthsGdl: event.hemoglobinTenthsGdl,
  collapseOrCoagulopathy: event.collapseOrCoagulopathy,
});

export const engineDataOfMeasurement = (event: MeasurementEvent): EngineData =>
  engineDataOfDraft(draftOfMeasurement(event));
