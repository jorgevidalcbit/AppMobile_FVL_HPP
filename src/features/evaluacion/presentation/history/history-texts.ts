/**
 * Texts of P-13 «Historial de mediciones» (E-09), in Spanish. The whole screen is proposed (the
 * analysis asks to keep every evaluation with its time but does not say how it is read), so every
 * text here is pending confirmation by the Fundación. The results are the engine's per measurement:
 * «Cumple» means that measurement met the definition and «No cumple» that it did not; neither
 * changes the diagnosis of the attention (that is P-05). No text here names the patient.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { MeasurementResult, Stage } from '../../../atencion';

export const HISTORY_COLUMNS = [
  'dateTime',
  'volume',
  'systolic',
  'diastolic',
  'heartRate',
  'shockIndex',
  'result',
  'stage',
] as const;

export type HistoryColumn = (typeof HISTORY_COLUMNS)[number];

// Encabezados cortos de la tabla.
export const COLUMN_TITLES: Readonly<Record<HistoryColumn, string>> = {
  dateTime: 'Fecha y hora',
  volume: 'Volumen',
  systolic: 'TAS',
  diastolic: 'TAD',
  heartRate: 'FC',
  shockIndex: 'IC',
  result: 'Resultado',
  stage: 'Estadio',
};

// Nombres completos, para que el lector de pantalla diga cada dato con su encabezado.
export const COLUMN_SPOKEN: Readonly<Record<HistoryColumn, string>> = {
  dateTime: 'Fecha y hora',
  volume: 'Volumen',
  systolic: 'Tensión sistólica',
  diastolic: 'Tensión diastólica',
  heartRate: 'Frecuencia cardíaca',
  shockIndex: 'Índice de choque',
  result: 'Resultado',
  stage: 'Estadio',
};

export const RESULT_LABELS: Readonly<Record<MeasurementResult, string>> = {
  MET: 'Cumple',
  NOT_MET: 'No cumple',
};

export const STAGE_LABELS: Readonly<Record<Stage, string>> = {
  1: 'Estadio I',
  2: 'Estadio II',
  3: 'Estadio III',
};

export const HISTORY_TEXTS = {
  title: 'Historial de mediciones',
  loading: 'Leyendo el historial…',
  empty: 'Todavía no hay mediciones registradas.',
  tableLabel: 'Tabla de mediciones, de la más reciente a la más antigua',
  noStage: 'Sin estadio',
  noShockIndex: 'Sin dato',
  // El estadio de una fila es el de esa medición; el de la atención no baja (V-21).
  stageNote:
    'El estadio de cada fila es el que calcula esa medición. El estadio de la atención no baja.',
  stepsTitle: 'Pasos e intervenciones',
  stepsEmpty: 'Todavía no hay pasos ni intervenciones registrados.',
  readError: 'No se pudo leer el historial. Intente de nuevo.',
  notFound: 'No se encontró esta atención en este equipo.',
  rulesUnavailable:
    'Las reglas clínicas no están disponibles en este dispositivo. No se puede calcular el historial; avise al equipo técnico.',
  retry: 'Reintentar',
  back: 'Volver',
  backHint: 'Deja el historial y vuelve a la pantalla anterior',
  measurement: (number: number): string => `Medición ${number.toString()}`,
} as const;
