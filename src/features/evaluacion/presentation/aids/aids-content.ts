/**
 * The text content of the consultation aids of P-06 (HU-08), taken from the functional analysis
 * (RN-08.1, RN-08.2 and P06-S07 to P06-S09, all from the flowchart), as plain data so a test reads
 * them without rendering anything. The aids are READ-ONLY: nothing here calculates a stage (V-06,
 * CA-08.4). The shock table and the base deficit classification are native text, so they are read
 * by a screen reader and grow with the text size of the device. The wheel of the shock index is a
 * PROVISIONAL text version (REC): it is replaced by the image the Fundación delivers, and it keeps the
 * flowchart's own values (V-03: the wheel says «menor a 0,9» where the rules say «menor de 1»). No
 * value here is the app's own.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ShockAid } from '../../../atencion';

export const AIDS_TEXTS = {
  // P-06: el bloque con las ayudas.
  blockTitle: 'Ayudas de clasificación',
  blockNote: 'Son de consulta: no calculan ni cambian el estadio.',
  // Botones de P-06 y títulos de cada ayuda.
  titles: {
    'shock-index-wheel': 'Rueda del índice de choque',
    'shock-table': 'Tabla de choque',
    'base-deficit': 'Gases arteriales',
  } satisfies Record<ShockAid, string>,
  subtitles: {
    'shock-index-wheel': 'Clasificación por índice de choque',
    'shock-table': 'Clasificación del choque hipovolémico por pérdida de volumen',
    'base-deficit': 'Clasificación del choque hipovolémico por déficit de base',
  } satisfies Record<ShockAid, string>,
  openHint: 'Abre la ayuda de consulta y se vuelve a esta pantalla con «Volver»',
  // Lo que se dice en cada ayuda.
  wheelNote:
    'Versión de texto de la rueda del flujograma, en espera de la imagen que entregue la Fundación.',
  readOnlyNote: 'Ayuda de consulta: no calcula ni cambia el estadio de la atención.',
  back: 'Volver',
  backHint: 'Cierra la ayuda y vuelve a la severidad',
} as const;

export type AidRow = {
  // Cada fila se lee de una vez: «etiqueta: valor, …».
  readonly title: string;
  readonly fields: readonly { readonly label: string; readonly value: string }[];
};

const field = (label: string, value: string): AidRow['fields'][number] => ({ label, value });

// P06-S07 · el texto del flujograma: I menor a 0,9 · II de 1 a 1,4 · III mayor a 1,4 · IV colapso.
export const WHEEL_ROWS: readonly AidRow[] = [
  { title: 'Estadio I', fields: [field('Índice de choque', 'Menor a 0,9')] },
  { title: 'Estadio II', fields: [field('Índice de choque', '1 a 1,4')] },
  { title: 'Estadio III', fields: [field('Índice de choque', 'Mayor a 1,4')] },
  { title: 'Estadio IV', fields: [field('Condición', 'Colapso')] },
];

// P06-S08 · RN-08.1: cuatro filas.
export const SHOCK_TABLE_ROWS: readonly AidRow[] = [
  {
    title: 'Pérdida de 10 a 15 % (500 a 1.000 mL)',
    fields: [
      field('Sensorio', 'Normal'),
      field('Perfusión', 'Normal'),
      field('Pulso', '60 a 90'),
      field('Presión sistólica', 'Mayor de 90'),
      field('Grado de choque', 'Choque compensado'),
      field('Transfusión', 'Usualmente no requerida'),
    ],
  },
  {
    title: 'Pérdida de 16 a 25 % (1.000 a 1.500 mL)',
    fields: [
      field('Sensorio', 'Normal o agitada'),
      field('Perfusión', 'Palidez y frialdad'),
      field('Pulso', '91 a 100'),
      field('Presión sistólica', '80 a 90'),
      field('Grado de choque', 'Leve'),
      field('Transfusión', 'Posible'),
    ],
  },
  {
    title: 'Pérdida de 26 a 35 % (1.500 a 2.000 mL)',
    fields: [
      field('Sensorio', 'Agitada'),
      field('Perfusión', 'Palidez, frialdad y sudoración'),
      field('Pulso', '101 a 120'),
      field('Presión sistólica', '70 a 79'),
      field('Grado de choque', 'Moderado'),
      field('Transfusión', 'Usualmente requerida'),
    ],
  },
  {
    title: 'Pérdida de más de 35 % (más de 2.000 mL)',
    fields: [
      field('Sensorio', 'Letárgica o inconsciente'),
      field('Perfusión', 'Palidez, frialdad, sudoración y llenado capilar mayor de 3 s'),
      field('Pulso', 'Mayor de 120'),
      field('Presión sistólica', 'Menor de 70'),
      field('Grado de choque', 'Severo'),
      field('Transfusión', 'Transfusión masiva probable'),
    ],
  },
];

// P06-S09 · RN-08.2: déficit de base al ingreso, clases I a IV (solo mediana/alta).
export const BASE_DEFICIT_ROWS: readonly AidRow[] = [
  {
    title: 'Clase I',
    fields: [
      field('Déficit de base', 'Menor o igual a 2'),
      field('Choque', 'Sin choque'),
      field('Transfusión', 'No'),
    ],
  },
  {
    title: 'Clase II',
    fields: [
      field('Déficit de base', 'Mayor de 2 hasta 6'),
      field('Choque', 'Leve'),
      field('Transfusión', 'Considerar'),
    ],
  },
  {
    title: 'Clase III',
    fields: [
      field('Déficit de base', 'Mayor de 6 hasta 10'),
      field('Choque', 'Moderado'),
      field('Transfusión', 'Sí'),
    ],
  },
  {
    title: 'Clase IV',
    fields: [
      field('Déficit de base', 'Mayor de 10'),
      field('Choque', 'Severo'),
      field('Transfusión', 'Transfusión masiva'),
    ],
  },
];

export const ROWS_OF_AID: Readonly<Record<ShockAid, readonly AidRow[]>> = {
  'shock-index-wheel': WHEEL_ROWS,
  'shock-table': SHOCK_TABLE_ROWS,
  'base-deficit': BASE_DEFICIT_ROWS,
};

// Lo que lee el lector de pantalla de una fila: el título y cada campo en una sola frase.
export const rowLabelOf = (row: AidRow): string =>
  `${row.title}. ${row.fields.map((item) => `${item.label}: ${item.value}`).join('. ')}.`;
