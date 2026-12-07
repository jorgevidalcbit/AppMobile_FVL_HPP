/**
 * Texts of P-08 «ABCDE» (HU-14): the steps A, B and C of the stage protocol and the medicines with the
 * dose of the protocol (RN-14.1, CA-14.4). The doses are texts to read, never numbers the app uses: what
 * travels is only that the dose was given (D14-05). The notices MSG-17 and MSG-18 are the engine's and
 * are not copied here. The wording of the support texts is proposed and waits for the confirmation of the
 * Fundación (V-02, V-22, V-25, V-38, V-39).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type {
  ComplexityLevel,
  MisoprostolRoute,
  StepLetter,
  TreatmentItem,
  TreatmentWriteError,
} from '../../atencion';

export const ABCDE_TEXTS = {
  title: 'ABCDE',
  loading: 'Cargando el ABCDE…',
  notFound: 'No se encontró la atención en este dispositivo.',
  readError: 'No se pudo leer el ABCDE. Intente de nuevo.',
  rulesUnavailable:
    'Las reglas clínicas no están disponibles en este dispositivo. Intente de nuevo; los pasos ya registrados no se pierden.',
  retry: 'Reintentar',
  done: 'Hecho',
  anotherDose: 'Registrar otra dosis',
  chooseRoute: 'Marque la vía de administración:',
  correct: 'Corregir',
  confirmVoid: 'Sí, quitar el registro',
  keepMark: 'No, conservar',
  continue: 'Continuar',
  continueHint: 'Sigue con el control del sangrado. No hace falta haber marcado todos los pasos.',
  back: 'Volver al manejo',
  backHint: 'Vuelve al manejo inmediato.',
  closed: 'La atención está cerrada: el ABCDE solo se consulta.',
  saveFailed: 'No se pudo guardar. Intente de nuevo.',
  limitReached: 'Se alcanzó el máximo de registros del ABCDE en esta atención.',
  itemUnavailable: 'Este elemento no está disponible en el estadio actual.',
  markGone: 'Ese registro ya no existe.',
  oxygenImage: 'Máscara con bolsa reservorio a 10 litros por minuto',
  controlPending: 'El control del sangrado y la remisión llegan con la historia HU-18.',
  controlBack: 'Volver al ABCDE',
} as const;

export const STEP_TITLES: Readonly<Record<StepLetter, string>> = {
  A: 'A · Vía aérea',
  B: 'B · Respiración',
  C: 'C · Circulación y paquete de primera línea',
  D: 'D · Diagnóstico diferencial 4T',
  E: 'E · Evitar la hipotermia',
};

export const stageText = (stage: 1 | 2 | 3 | null): string | null =>
  stage === null ? null : `Estadio ${stage === 1 ? 'I' : stage === 2 ? 'II' : 'III'}`;

export const ROUTE_LABELS: Readonly<Record<MisoprostolRoute, string>> = {
  SUBLINGUAL: 'Sublingual',
  INTRARRECTAL: 'Intrarrectal',
};

// La indicación del paso B (CA-14.10).
export const OXYGEN_TEXT =
  'Administre oxígeno por máscara con bolsa reservorio a 10 litros por minuto';

const TITLES: Readonly<Record<TreatmentItem, string>> = {
  AIRWAY: 'Verifique vía aérea permeable',
  VENTILATION: 'Verifique oximetría de pulso y ventilación adecuada',
  IV_ACCESS: 'Accesos venosos',
  FLUID_BOLUS: 'Bolo de líquidos endovenosos',
  OXYTOCIN: 'Oxitocina',
  METHYLERGONOVINE: 'Metilergonovina',
  MISOPROSTOL: 'Misoprostol',
  TRANEXAMIC_ACID: 'Ácido tranexámico',
  LAB_REQUEST: 'Solicitud de paraclínicos',
  UTERINE_MASSAGE: 'Masaje uterino',
  DIAGNOSIS_4T: 'Diagnóstico diferencial 4T',
  CAUSES_4T: 'Causas del diagnóstico 4T',
  AVOID_HYPOTHERMIA: 'Evitar la hipotermia',
  TANN: 'Traje antichoque no neumático (TANN)',
  AORTIC_COMPRESSION: 'Compresión externa de la aorta',
  HEMOSTATIC_BALLOON: 'Balón hemostático',
};

export const itemTitle = (item: TreatmentItem): string => TITLES[item];

export type ItemContext = {
  readonly stage: 1 | 2 | 3 | null;
  readonly level: ComplexityLevel;
};

// El texto del protocolo de cada elemento (RN-14.1, RN-14.2); nulo si no lleva.
export const itemDetail = (item: TreatmentItem, context: ItemContext): string | null => {
  switch (item) {
    case 'AIRWAY':
      return null;
    case 'VENTILATION':
      return OXYGEN_TEXT;
    case 'IV_ACCESS':
      return 'Coloque 2 accesos venosos en el mismo brazo, de diámetro 16-18 corto.';
    case 'FLUID_BOLUS':
      // En estadio III los bolos son de 250 mL; cómo se relaciona con el bolo único de 500 cc queda en V-25.
      return context.stage === 3
        ? 'Bolos de cristaloides precalentados de 250 mL.'
        : 'Bolo único precalentado de 500 cc de cristaloides.';
    case 'OXYTOCIN':
      return 'Dosis: 40 unidades en 500 cc de solución salina a 60 cc/hora por bomba de infusión.';
    case 'METHYLERGONOVINE':
      return 'Dosis: 0,2 mg IM cada 20 minutos las dos primeras dosis y luego cada 4 horas. Máximo 5 dosis.';
    case 'MISOPROSTOL':
      return 'Dosis: 800 mcg sublingual u 800 mcg intrarrectal.';
    case 'TRANEXAMIC_ACID':
      return 'Dosis: 1 g IV en infusión rápida en los primeros 3 minutos del diagnóstico. Repita 1 g si el sangrado persiste a los 30 minutos.';
    case 'LAB_REQUEST':
      // En mediana y alta complejidad con estadio III la solicitud no lleva «(si disponible)» (V-39).
      return context.level !== 'LOW' && context.stage === 3
        ? 'Solicite PTT, INR y fibrinógeno.'
        : 'Solicite hemograma, PTT, INR y fibrinógeno (si disponible).';
    case 'UTERINE_MASSAGE':
      return 'Realice la maniobra de masaje uterino.';
    case 'DIAGNOSIS_4T':
      return 'Identifique la causa según las 4T: Tono, Trauma, Tejido, Trombina.';
    case 'CAUSES_4T':
      return null;
    case 'AVOID_HYPOTHERMIA':
      return 'Mantenga a la paciente abrigada y utilice líquidos endovenosos tibios.';
    case 'TANN':
      return 'Coloque el traje antichoque no neumático.';
    case 'AORTIC_COMPRESSION':
      return 'Si está entrenado, realice la compresión externa de la aorta.';
    case 'HEMOSTATIC_BALLOON':
      return 'Si está entrenado, coloque el balón hemostático.';
  }
};

// La hora de un registro: el estado se dice con texto y hora, no solo con el color (CA-14.16).
export const stepMarkText = (clock: string): string => `Hecho a las ${clock}`;

export const doseMarkText = (
  ordinal: number | null,
  route: MisoprostolRoute | null,
  clock: string,
): string => {
  const parts = [
    ordinal === null ? 'Dosis' : `Dosis ${ordinal.toString()}`,
    ...(route === null ? [] : [ROUTE_LABELS[route].toLowerCase()]),
    `hecha a las ${clock}`,
  ];
  return parts.join(' · ');
};

export const markHint = (title: string): string => `Marca ${title} y guarda la hora.`;

export const correctHint = (title: string, clock: string): string =>
  `Quita el registro de ${title} de las ${clock}. Queda guardado como un error de registro.`;

export const confirmVoidText = (clock: string): string =>
  `Se quitará el registro de las ${clock}. Queda guardado en el historial como error de registro.`;

export const writeErrorText = (error: TreatmentWriteError): string => {
  switch (error) {
    case 'ATENCION_CERRADA':
      return ABCDE_TEXTS.closed;
    case 'LIMITE_DE_REGISTROS':
      return ABCDE_TEXTS.limitReached;
    case 'ATENCION_NO_ENCONTRADA':
      return ABCDE_TEXTS.notFound;
    case 'REGLAS_NO_DISPONIBLES':
      return ABCDE_TEXTS.rulesUnavailable;
    case 'ELEMENTO_NO_DISPONIBLE':
      return ABCDE_TEXTS.itemUnavailable;
    case 'REGISTRO_NO_ENCONTRADO':
      return ABCDE_TEXTS.markGone;
    case 'VIA_REQUERIDA':
    case 'VIA_NO_APLICA':
      return ABCDE_TEXTS.saveFailed;
  }
};
