/**
 * The mark of massive hemorrhage of an attention (HU-10, R-MA-01 to R-MA-03), read from the state the
 * rules engine rebuilds from the saved measurements. The mark is calculated, never stored: the
 * engine sets `hemorragia_masiva` when the HPP is confirmed and the volume is over 2,000 mL or the
 * shock index over 1.7, and keeps it once set, whatever later measurements say. A missing datum
 * leaves the mark undetermined unless the other criterion already confirms it; the app never shows
 * «No» for lack of data (CA-10.5), it shows the mark only when it is «Sí». The notice MSG-13 is the
 * engine's, with its variant by level: in medium or high complexity it names the massive transfusion
 * protocol; in low complexity it is only the mark, without the package (V-13, CA-10.8). The
 * thresholds belong to the engine: this module copies none. Pure code apart from the engine call.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { EstadoSesion, MotorPort } from '../../../core/motor';

export type MassiveVariant = 'mediana_alta' | 'baja';

// MSG-13 tal como lo da el motor para el nivel de la atención.
export type MassiveNotice = {
  readonly text: string;
  readonly variant: MassiveVariant;
  readonly critical: boolean;
};

export type Massive = {
  // La marca está en «Sí» (con persistencia una vez activa).
  readonly marked: boolean;
  // Sin la marca y sin poder descartarla por un dato que falta (CA-10.5); nunca se muestra como «No».
  readonly undetermined: boolean;
  // El aviso del motor; solo con la marca. Nulo si el motor no lo dio.
  readonly notice: MassiveNotice | null;
  // El paquete de transfusión masiva solo se activa en mediana o alta complejidad (RN-10.2).
  readonly transfusionPackage: boolean;
};

export type ReadMassiveInput = {
  readonly motor: MotorPort;
  // Estado reconstruido con todas las mediciones (`reconstructState`).
  readonly state: EstadoSesion;
};

const SCREEN = 'P-06';
const MSG_MASSIVE = 'MSG-13';

const isVariant = (value: string | undefined): value is MassiveVariant =>
  value === 'mediana_alta' || value === 'baja';

export const NOT_MASSIVE: Massive = {
  marked: false,
  undetermined: false,
  notice: null,
  transfusionPackage: false,
};

export const readMassive = ({ motor, state }: ReadMassiveInput): Massive => {
  const shown = motor.evaluate({ ...state, pantalla: SCREEN }, SCREEN, 'mostrar', {
    registrarHistorial: false,
  });
  const marked = state.sesion.hemorragia_masiva === true;
  if (!marked) {
    return {
      ...NOT_MASSIVE,
      undetermined: shown.derivadas.hemorragia_masiva_calc === null,
    };
  }
  const item = shown.alertas.find((alert) => alert.msg === MSG_MASSIVE);
  const variant = item?.variante;
  const notice =
    item === undefined || !isVariant(variant)
      ? null
      : { text: item.texto, variant, critical: item.severidad === 'critica' };
  return {
    marked: true,
    undetermined: false,
    notice,
    transfusionPackage: notice?.variant === 'mediana_alta',
  };
};
