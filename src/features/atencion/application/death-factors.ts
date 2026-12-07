/**
 * The seven factors of the box «Probabilidad de muerte» of P-05 (HU-09, RN-09.1) as the rules engine
 * highlights them for the last saved measurement. Only two of them are data the app has: the
 * hemoglobin (box «menor de 10» or exact value up to 10.0) and the shock index (above 1.4). The other
 * five (active management of the third stage, base deficit, time to the start of the management,
 * major surgery and fibrinogen) have no field, so they are listed and never highlighted: nothing is
 * inferred (CA-09.5, V-12). The thresholds belong to the engine; this module copies none. Pure code
 * apart from the engine call.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { EstadoSesion, MotorPort } from '../../../core/motor';

// En el orden de la caja del flujograma (RN-09.1).
export const DEATH_FACTOR_IDS = [
  'third-stage',
  'hemoglobin',
  'shock-index',
  'base-deficit',
  'management-delay',
  'major-surgery',
  'fibrinogen',
] as const;

export type DeathFactorId = (typeof DEATH_FACTOR_IDS)[number];

export type DeathFactor = {
  readonly id: DeathFactorId;
  // El motor lo resalta con la última medición; siempre falso para un factor sin campo.
  readonly highlighted: boolean;
  // La app tiene el dato con el que se resalta (hemoglobina e IC).
  readonly hasField: boolean;
};

export type ReadDeathFactorsInput = {
  readonly motor: MotorPort;
  // Estado reconstruido con todas las mediciones (`reconstructState`); sus datos son los de la última.
  readonly state: EstadoSesion;
};

const SCREEN = 'P-05';

// Elemento de visibilidad del motor que resalta cada factor que sí es un campo (R-PM-01, R-PM-02).
const HIGHLIGHT_ELEMENT: Readonly<Partial<Record<DeathFactorId, string>>> = {
  hemoglobin: 'resaltar_hb',
  'shock-index': 'resaltar_ic_pm',
};

export const readDeathFactors = ({
  motor,
  state,
}: ReadDeathFactorsInput): readonly DeathFactor[] => {
  const shown = motor.evaluate({ ...state, pantalla: SCREEN }, SCREEN, 'mostrar', {
    registrarHistorial: false,
  });
  return DEATH_FACTOR_IDS.map((id): DeathFactor => {
    const element = HIGHLIGHT_ELEMENT[id];
    return {
      id,
      hasField: element !== undefined,
      highlighted: element !== undefined && shown.visibilidad[element]?.visible === true,
    };
  });
};
