/**
 * Texts of P-03 «Evaluación clínica» and P-04 «Resumen antes de confirmar» (HU-03), in Spanish. The
 * names of the fields and the labels of the options are the ones of the rules engine (a test compares
 * them with its JSON, so a change in the rules cannot leave a screen saying something else); the
 * messages MSG-02, MSG-04, MSG-05 and MSG-06 come from the engine at run time and are not copied here.
 * The texts below marked as proposed are pending confirmation by the Fundación. No text here names
 * the patient.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { isAppError } from '../../../core/errors/app-error';
import { errorMessage } from '../../../core/errors/error-catalog';
import type {
  BleedingMethod,
  BleedingTime,
  CapillaryRefill,
  CeilingIssue,
  Consciousness,
  EvaluationField,
  HemoglobinState,
  SkinColor,
} from '../../atencion';

// Nombre de cada campo, el mismo que el motor pone en sus mensajes (`pantallas[P-03].campos`).
export const FIELD_NAMES: Readonly<Record<EvaluationField, string>> = {
  bleedingMl: 'Volumen de sangrado',
  method: 'Método de medición del sangrado',
  bleedingTime: 'Tiempo de sangrado',
  abnormalUterineTone: 'Tono uterino anormal',
  systolic: 'TAS',
  diastolic: 'TAD',
  heartRate: 'FC',
  temperatureTenthsC: 'Temperatura',
  consciousness: 'Estado de conciencia',
  skinColor: 'Color de la piel',
  capillaryRefill: 'Llenado capilar',
  hemoglobinState: 'Hemoglobina menor o igual de 10 g/dL',
  hemoglobinTenthsGdl: 'Hemoglobina (valor exacto)',
  collapseOrCoagulopathy: 'Colapso cardiovascular o coagulopatía',
};

// Rótulo que ve la persona en P-03 (HUHPP_003). Es el nombre del motor salvo en los tres signos
// vitales, que el documento aprobado nombra completos y con la sigla entre paréntesis.
export const FIELD_LABELS: Readonly<Record<EvaluationField, string>> = {
  ...FIELD_NAMES,
  systolic: 'Presión arterial sistólica (TAS)',
  diastolic: 'Presión arterial diastólica (TAD)',
  heartRate: 'Frecuencia cardíaca (FC)',
};

// El campo dentro de una frase («El valor de TAS…»).
export const SENTENCE_NAMES = {
  bleedingMl: 'volumen de sangrado',
  systolic: 'TAS',
  diastolic: 'TAD',
  heartRate: 'FC',
  temperatureTenthsC: 'temperatura',
  hemoglobinTenthsGdl: 'hemoglobina',
} as const;

// Lo que lee el lector de pantalla en cada campo numérico: incluye la unidad completa.
export const FIELD_ACCESSIBILITY_LABELS = {
  bleedingMl: 'Volumen de sangrado en mililitros',
  systolic: 'TAS, presión arterial sistólica en milímetros de mercurio',
  diastolic: 'TAD, presión arterial diastólica en milímetros de mercurio',
  heartRate: 'FC, frecuencia cardíaca en latidos por minuto',
  temperatureTenthsC: 'Temperatura en grados Celsius',
  hemoglobinTenthsGdl: 'Hemoglobina, valor exacto en gramos por decilitro',
} as const;

export const METHOD_LABELS: Readonly<Record<BleedingMethod, string>> = {
  GRADUATED_BAG: 'Bolsa graduada',
  COMPRESS_WEIGHT: 'Peso de compresas',
  VISUAL_ESTIMATE: 'Estimación visual',
};

// Texto de cada opción en el selector de P-03 (HUHPP_003). La bolsa graduada lleva su capacidad y su
// graduación; el motor la llama solo «Bolsa graduada» (el resumen usa ese nombre corto), y una prueba
// comprueba que el texto del motor sea el comienzo del de la opción.
export const METHOD_OPTION_LABELS: Readonly<Record<BleedingMethod, string>> = {
  ...METHOD_LABELS,
  GRADUATED_BAG: 'Bolsa graduada (1,5 litros con graduación cada 100 mL)',
};

export const BLEEDING_TIME_LABELS: Readonly<Record<BleedingTime, string>> = {
  LESS_THAN_2H: 'Menos de 2 horas',
  TWO_HOURS_OR_MORE: '2 horas o más',
};

export const CONSCIOUSNESS_LABELS: Readonly<Record<Consciousness, string>> = {
  NORMAL: 'Normal',
  AGITATED: 'Agitada',
  CONFUSED: 'Confusa',
  LETHARGIC: 'Letárgica o sin respuesta',
};

export const SKIN_COLOR_LABELS: Readonly<Record<SkinColor, string>> = {
  NORMAL: 'Normal',
  PALE_SWEATY: 'Pálida o sudorosa',
  CYANOTIC: 'Cianótica',
};

export const CAPILLARY_REFILL_LABELS: Readonly<Record<CapillaryRefill, string>> = {
  UP_TO_3S: '3 segundos o menos',
  OVER_3S: 'Más de 3 segundos',
};

export const HEMOGLOBIN_STATE_LABELS: Readonly<Record<HemoglobinState, string>> = {
  UNDER_10: 'Menor o igual de 10 g/dL',
  NOT_AVAILABLE: 'Dato no disponible en el momento',
};

export const YES_LABEL = 'Sí';
export const NO_LABEL = 'No';

// «Tono uterino anormal» (HUHPP_003): cada opción dice cuándo se elige. «Sí» (útero blando o atónico)
// cuenta para la condición B del diagnóstico; «No» (útero firme), no.
export const UTERINE_TONE_YES_LABEL = 'Seleccione "Sí" si el útero está blando o atónico';
export const UTERINE_TONE_NO_LABEL = 'Seleccione "No" si el útero está firme';

// Descripción de la imagen de apoyo bajo el índice de choque (HUHPP_003): lo mismo que dice la imagen,
// con coma decimal como el resto de la app. Los cortes son los de la imagen aprobada (Estadio I «menor
// a 0,9»); las reglas del motor usan «menor de 1» (V-03, HU-07) y no se cambian aquí.
export const SHOCK_INDEX_REFERENCE_LABEL =
  'Clasificación de las etapas del choque hipovolémico de acuerdo con el índice de choque. ' +
  'Estadio I: menor a 0,9. Estadio II: de 1 a 1,4. Estadio III: mayor a 1,4. Estadio IV: colapso.';

export const EVALUATION_TEXTS = {
  title: 'Evaluación clínica',
  bleedingBlock: 'Sangrado',
  vitalsBlock: 'Signos vitales',
  findingsBlock: 'Hallazgos clínicos',
  review: 'Revisar y confirmar',
  reviewing: 'Revisando…',
  back: 'Volver',
  retry: 'Reintentar',
  confirm: 'Confirmar',
  correct: 'Corregir',
  correctData: 'Corregir datos',
  saving: 'Guardando…',
  shockIndex: 'Índice de choque (IC)',
  shockIndexEmpty: '—',
  shockIndexHint: 'Se calcula con la FC y la TAS',
  shockIndexReference: 'Clasificación del choque',
  shockIndexReferenceTap: 'Toque para ampliar la imagen',
  shockIndexZoomHint: 'Se abre a pantalla completa para leer mejor los estadios del choque.',
  shockIndexZoomScroll: 'Deslice para moverse por la imagen. Use + y − para acercar o alejar.',
  shockIndexZoomIn: 'Acercar imagen',
  shockIndexZoomOut: 'Alejar imagen',
  shockIndexZoomFit: 'Ver completa',
  shockIndexZoomClose: 'Cerrar',
  requiredMark: 'obligatorio',
  optionalMark: 'opcional',
  requiredField: 'Dato obligatorio.',
  typeField: 'El valor no es del tipo esperado.',
  crossField: 'Revise la TAS y la TAD.',
  temperatureHint: 'Opcional. Un decimal como máximo.',
  hemoglobinHint:
    'Opcional. Un decimal como máximo. Con el valor exacto, las casillas se ajustan solas.',
  hemoglobinExact: 'Valor exacto (g/dL)',
  hemoglobinChecks: 'Hemoglobina',
  clearChoiceHint: 'Toque de nuevo para dejar sin respuesta',
  noAnswer: 'Sin dato',
  rulesUnavailable:
    'Las reglas clínicas no están disponibles en este dispositivo. No se puede calcular el diagnóstico; avise al equipo técnico.',
  saveError:
    'No se pudo guardar la evaluación. Revise la conexión de almacenamiento e intente de nuevo.',
  reviewError: 'No se pudo revisar la evaluación. Intente de nuevo.',
  notFound: 'No se encontró esta atención en este equipo.',
  closed: 'La atención está cerrada: ya no admite evaluaciones.',
  patientDataMissing: 'Faltan los datos de la paciente. Complételos antes de evaluar.',
  limitReached: 'Esta atención ya tiene el máximo de 200 evaluaciones.',
  invalid: 'La evaluación ya no es válida. Corrija los datos e intente de nuevo.',
  emptyDraft: 'No hay una evaluación por revisar. Vuelva a la evaluación clínica.',
  summaryTitle: 'Resumen de la evaluación',
  summarySubtitle: 'Revise los datos antes de confirmar. Al confirmar no se pueden editar.',
  registered: 'Evaluación registrada.',
} as const;

// Los seis campos que se escriben como número.
export type NumericField = keyof typeof SENTENCE_NAMES;

// Techo absoluto (D3-12): propio, el motor no lo conoce. Propuesto: la Fundación confirma los valores.
export const ceilingMessage = ({ field, limit, bound, unit }: CeilingIssue): string =>
  `El valor de ${SENTENCE_NAMES[field]} no puede ser ${limit === 'max' ? 'mayor' : 'menor'} que ${bound.toString()} ${unit}.`;

export const unreadableMessage = (field: NumericField, decimal: boolean): string =>
  decimal
    ? `Escriba ${SENTENCE_NAMES[field]} como número con un decimal como máximo.`
    : `Escriba ${SENTENCE_NAMES[field]} como número entero.`;

// Un disco lleno se dice aparte porque el usuario puede resolverlo; el resto, con el texto general.
export const saveErrorMessage = (error: unknown): string =>
  isAppError(error) && error.code === 'storage-full'
    ? errorMessage('N-27')
    : EVALUATION_TEXTS.saveError;

// IC en pantalla: dos decimales y coma, o «—» sin datos.
export const shockIndexReading = (text: string | null): string =>
  text === null ? 'Índice de choque sin calcular' : `Índice de choque ${text}`;
