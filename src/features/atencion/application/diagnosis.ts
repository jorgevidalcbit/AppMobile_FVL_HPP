/**
 * Reading the diagnosis result of an attention (HU-04, P-05) from the state the rules engine rebuilds
 * from the saved measurements. The result is calculated, never stored (D4-02): `CONFIRMED` once any
 * measurement meets criterion A or B (it stays confirmed afterwards), `NOT_MET` while none has, and
 * `null` (undetermined) when there is nothing to read (CA-04.11). The thresholds belong to the
 * engine: this module copies none. With the HPP confirmed it also gives the seven factors of the box
 * «Probabilidad de muerte» (HU-09). Pure code apart from the engine calls.
 *
 * @author Jorge Vidal Orozco
 * @version 1.2.0
 */

import type { EstadoSesion, MotorPort } from '../../../core/motor';
import { compareEvents, type MeasurementEvent } from '../domain';
import { readDeathFactors, type DeathFactor } from './death-factors';

export type DiagnosisResult = 'CONFIRMED' | 'NOT_MET';

export type DiagnosisCriterion = 'A' | 'B';

// Los avisos de P-05 que son de esta historia; el resto de los avisos del motor son de HU posteriores.
export const DIAGNOSIS_NOTICE_IDS = ['MSG-08', 'MSG-09', 'MSG-34'] as const;

export type DiagnosisNoticeId = (typeof DIAGNOSIS_NOTICE_IDS)[number];

export type DiagnosisNotice = {
  readonly id: DiagnosisNoticeId;
  readonly text: string;
  readonly critical: boolean;
};

export type Diagnosis = {
  readonly result: DiagnosisResult;
  // Criterio de la primera medición que confirmó; nulo con «No cumple».
  readonly criterion: DiagnosisCriterion | null;
  // Signos anormales de esa medición, con el texto del motor (solo con el criterio B).
  readonly signs: readonly string[];
  // Hora de la primera confirmación (la fija el motor una sola vez) y su desplazamiento horario.
  readonly confirmedAt: number | null;
  readonly confirmedOffsetMin: number | null;
  readonly notices: readonly DiagnosisNotice[];
  // La caja «Probabilidad de muerte» (HU-09): los siete factores con el resaltado de la última
  // medición; vacía mientras la hemorragia no esté confirmada.
  readonly deathFactors: readonly DeathFactor[];
};

export type ReadDiagnosisInput = {
  readonly motor: MotorPort;
  // Estado reconstruido con todas las mediciones (`reconstructState`).
  readonly state: EstadoSesion;
  readonly measurements: readonly MeasurementEvent[];
};

const DIAGNOSIS_SCREEN = 'P-05';
const SUMMARY_SCREEN = 'P-04';

const isDiagnosisNoticeId = (value: string): value is DiagnosisNoticeId =>
  DIAGNOSIS_NOTICE_IDS.some((id) => id === value);

// Los signos del criterio B de la medición que confirmó, tal como los nombra el motor.
const signsOf = (
  motor: MotorPort,
  confirming: EstadoSesion['mediciones'][number] | undefined,
): readonly string[] => {
  if (confirming === undefined) {
    return [];
  }
  const result = motor.evaluate(
    motor.newSession({ pantalla: SUMMARY_SCREEN, ahora: confirming.ts, datos: confirming.datos }),
    SUMMARY_SCREEN,
    'confirmar',
    { registrarHistorial: false },
  );
  const signs = result.derivadas.signos_criterio_b;
  return Array.isArray(signs)
    ? signs.filter((sign): sign is string => typeof sign === 'string')
    : [];
};

// Desplazamiento horario de la medición que se guardó a esa hora (la primera en el orden de eventos).
const offsetAt = (measurements: readonly MeasurementEvent[], at: number | null): number | null =>
  at === null
    ? null
    : ([...measurements].sort(compareEvents).find((event) => event.occurredAt === at)?.offsetMin ??
      null);

// Los avisos de P-05 con los datos de la medición que confirmó (si la hubo): el texto de MSG-08 lleva
// la letra del criterio y el motor la saca de los datos de la última medición, así que con una
// medición posterior mostraría otra letra (o ninguna) y contradiría el criterio ya confirmado.
const noticesOf = (
  motor: MotorPort,
  state: EstadoSesion,
  confirming?: EstadoSesion['mediciones'][number],
): readonly DiagnosisNotice[] => {
  const shown = motor.evaluate(
    { ...state, pantalla: DIAGNOSIS_SCREEN, datos: confirming?.datos ?? state.datos },
    DIAGNOSIS_SCREEN,
    'mostrar',
    { registrarHistorial: false },
  );
  return DIAGNOSIS_NOTICE_IDS.flatMap((id) => {
    const item = shown.alertas.find((alert) => alert.msg === id);
    return item === undefined || !isDiagnosisNoticeId(item.msg)
      ? []
      : [{ id: item.msg, text: item.texto, critical: item.severidad === 'critica' }];
  });
};

export const readDiagnosis = ({
  motor,
  state,
  measurements,
}: ReadDiagnosisInput): Diagnosis | null => {
  if (measurements.length === 0) {
    return null;
  }
  const { sesion } = state;
  if (sesion.hpp_confirmada) {
    const criterion = sesion.criterio_confirmador;
    const confirmedAt = sesion.t_confirmacion;
    const confirming = state.mediciones.find((measurement) => measurement.resultado === 'hpp');
    return {
      result: 'CONFIRMED',
      criterion,
      signs: criterion === 'B' ? signsOf(motor, confirming) : [],
      confirmedAt,
      confirmedOffsetMin: offsetAt(measurements, confirmedAt),
      notices: noticesOf(motor, state, confirming),
      deathFactors: readDeathFactors({ motor, state }),
    };
  }
  if (sesion.resultado_diagnostico === 'no_cumple') {
    return {
      result: 'NOT_MET',
      criterion: null,
      signs: [],
      confirmedAt: null,
      confirmedOffsetMin: null,
      notices: noticesOf(motor, state),
      deathFactors: [],
    };
  }
  return null;
};
