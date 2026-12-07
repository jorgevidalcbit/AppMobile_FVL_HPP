/**
 * What P-13 says for a measurement, as pure code so a test reads it without rendering anything
 * (E-09): the cells of the table, in the order of `HISTORY_COLUMNS`, and the sentence a screen reader
 * says for the whole row with each value after its header (CA-E09.5). The rows come from the service
 * already ordered; here there is only text.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { formatIC, formatVisitDateTime, type HistoryRow } from '../../../atencion';
import {
  COLUMN_SPOKEN,
  HISTORY_COLUMNS,
  HISTORY_TEXTS,
  RESULT_LABELS,
  STAGE_LABELS,
  type HistoryColumn,
} from './history-texts';

const shockIndexTextOf = (row: HistoryRow): string =>
  row.shockIndex === null ? HISTORY_TEXTS.noShockIndex : formatIC(row.shockIndex);

const stageTextOf = (row: HistoryRow): string =>
  row.stage === null ? HISTORY_TEXTS.noStage : STAGE_LABELS[row.stage];

// Un dato de la fila, tal como se lee en la tabla.
export const cellOf = (row: HistoryRow, column: HistoryColumn): string => {
  switch (column) {
    case 'dateTime':
      return formatVisitDateTime(row.at, row.offsetMin);
    case 'volume':
      return `${row.bleedingMl.toString()} mL`;
    case 'systolic':
      return row.systolic.toString();
    case 'diastolic':
      return row.diastolic.toString();
    case 'heartRate':
      return row.heartRate.toString();
    case 'shockIndex':
      return shockIndexTextOf(row);
    case 'result':
      return RESULT_LABELS[row.result];
    case 'stage':
      return stageTextOf(row);
  }
};

export const cellsOf = (row: HistoryRow): readonly string[] =>
  HISTORY_COLUMNS.map((column) => cellOf(row, column));

// La fila entera para un lector de pantalla: «Medición 3. Fecha y hora: …. Volumen: ….».
export const rowLabelOf = (row: HistoryRow): string =>
  [
    HISTORY_TEXTS.measurement(row.number),
    ...HISTORY_COLUMNS.map((column) => `${COLUMN_SPOKEN[column]}: ${cellOf(row, column)}`),
  ].join('. ');
