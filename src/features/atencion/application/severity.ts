/**
 * Reading the stage of the hemorrhage of an attention (HU-07, P-06) from the state the rules engine
 * rebuilds from the saved measurements. The stage is calculated, never stored (D7-03): it is the
 * engine's `estadio_actual`, the stage the last eligible measurement gave: it is worked out again with
 * every evaluation, also downwards (HUHPP_006, scenario 8; V-52). The stage by IC and the stage by volume are those of the measurement that assigned
 * it (D7-06). The mark of massive hemorrhage (HU-10) comes with it. The thresholds belong to the
 * engine: this module copies none. Pure code apart from the engine calls.
 *
 * @author Jorge Vidal Orozco
 * @version 1.2.0
 */

import type { EstadoSesion, MotorPort } from '../../../core/motor';
import {
  compareEvents,
  type CapillaryRefill,
  type Consciousness,
  type MeasurementEvent,
  type SkinColor,
} from '../domain';
import { readMassive, type Massive } from './massive';

export type Stage = 1 | 2 | 3;

// El aviso de P-06 que es de esta historia; el resto de los avisos del motor son de HU posteriores.
export const SEVERITY_NOTICE_IDS = ['MSG-11'] as const;

export type SeverityNoticeId = (typeof SEVERITY_NOTICE_IDS)[number];

export type SeverityNotice = {
  readonly id: SeverityNoticeId;
  readonly text: string;
  readonly critical: boolean;
};

// La medición que asignó el estadio actual, con lo que P-06 dice de ella.
export type StageAssigner = {
  // Número de la medición en el orden de eventos (1 es la primera).
  readonly number: number;
  readonly at: number;
  readonly offsetMin: number;
  readonly shockIndex: number | null;
  readonly bleedingMl: number;
  // Versión del conjunto de reglas con que se guardó esa medición (CA-07.11).
  readonly rulesVersion: string;
};

// Hallazgos informativos de la última medición (P06-S04); nulo = sin dato.
export type SeverityFindings = {
  readonly consciousness: Consciousness | null;
  readonly skinColor: SkinColor | null;
  readonly capillaryRefill: CapillaryRefill | null;
  readonly temperatureTenthsC: number | null;
};

export type Severity = {
  readonly stage: Stage;
  // Estadio por IC y por volumen de la medición que asignó el estadio (nulo: no aporta estadio).
  readonly stageByIc: Stage | null;
  readonly stageByVolume: Stage | null;
  readonly assignedBy: StageAssigner;
  readonly findings: SeverityFindings;
  readonly notices: readonly SeverityNotice[];
  // La marca de hemorragia masiva con su aviso MSG-13 (HU-10); el banner solo sale con la marca.
  readonly massive: Massive;
};

export type ReadSeverityInput = {
  readonly motor: MotorPort;
  // Estado reconstruido con todas las mediciones (`reconstructState`).
  readonly state: EstadoSesion;
  readonly measurements: readonly MeasurementEvent[];
};

const SEVERITY_SCREEN = 'P-06';
const SUMMARY_SCREEN = 'P-04';

export const isStage = (value: unknown): value is Stage =>
  value === 1 || value === 2 || value === 3;

const isSeverityNoticeId = (value: string): value is SeverityNoticeId =>
  SEVERITY_NOTICE_IDS.some((id) => id === value);

// Estadio por IC y por volumen de una medición, tal como los deriva el motor sobre sus datos.
const componentsOf = (
  motor: MotorPort,
  measurement: EstadoSesion['mediciones'][number],
): { readonly byIc: Stage | null; readonly byVolume: Stage | null } => {
  const result = motor.evaluate(
    motor.newSession({ pantalla: SUMMARY_SCREEN, ahora: measurement.ts, datos: measurement.datos }),
    SUMMARY_SCREEN,
    'confirmar',
    { registrarHistorial: false },
  );
  const byIc = result.derivadas.estadio_ic;
  const byVolume = result.derivadas.estadio_volumen;
  return {
    byIc: isStage(byIc) ? byIc : null,
    byVolume: isStage(byVolume) ? byVolume : null,
  };
};

const noticesOf = (motor: MotorPort, state: EstadoSesion): readonly SeverityNotice[] => {
  const shown = motor.evaluate(
    { ...state, pantalla: SEVERITY_SCREEN },
    SEVERITY_SCREEN,
    'mostrar',
    {
      registrarHistorial: false,
    },
  );
  return SEVERITY_NOTICE_IDS.flatMap((id) => {
    const item = shown.alertas.find((alert) => alert.msg === id);
    return item === undefined || !isSeverityNoticeId(item.msg)
      ? []
      : [{ id: item.msg, text: item.texto, critical: item.severidad === 'critica' }];
  });
};

export const readSeverity = ({
  motor,
  state,
  measurements,
}: ReadSeverityInput): Severity | null => {
  const stage = state.sesion.estadio_actual;
  if (!isStage(stage) || measurements.length === 0) {
    return null;
  }
  // Solo asignan estadio las mediciones desde la primera positiva (R-ES-01 a R-ES-03).
  const firstPositive = state.mediciones.findIndex(
    (measurement) => measurement.resultado === 'hpp',
  );
  if (firstPositive === -1) {
    return null;
  }
  // La medición que dejó el estadio vigente es la última elegible que lo calculó (V-52).
  const index = state.mediciones.findLastIndex(
    (measurement, position) => position >= firstPositive && measurement.estadio_calculado === stage,
  );
  const assigning = state.mediciones[index];
  // Las mediciones del estado se reaplicaron en el orden de eventos: la misma posición es el evento.
  const ordered = [...measurements].sort(compareEvents);
  const event = ordered[index];
  const last = ordered[ordered.length - 1];
  if (assigning === undefined || event === undefined || last === undefined) {
    return null;
  }
  const { byIc, byVolume } = componentsOf(motor, assigning);
  return {
    stage,
    stageByIc: byIc,
    stageByVolume: byVolume,
    assignedBy: {
      number: index + 1,
      at: event.occurredAt,
      offsetMin: event.offsetMin,
      shockIndex: assigning.ic,
      bleedingMl: event.bleedingMl,
      rulesVersion: event.rulesVersion,
    },
    findings: {
      consciousness: last.consciousness,
      skinColor: last.skinColor,
      capillaryRefill: last.capillaryRefill,
      temperatureTenthsC: last.temperatureTenthsC,
    },
    notices: noticesOf(motor, state),
    massive: readMassive({ motor, state }),
  };
};
