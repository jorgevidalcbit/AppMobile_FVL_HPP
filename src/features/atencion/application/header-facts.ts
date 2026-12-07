/**
 * Reads what the header needs about one attention: the attention and its events. The events are the
 * start and (since HU-03) the confirmed measurements, each with the IC that the rules engine
 * computes from its heart rate and systolic pressure. Without a valid set of rules the IC is empty
 * and the header still opens: it never throws because of the engine (CA-E08.7). Later stories add
 * the other events to the reading.
 *
 * Since HU-07 it also reads the stage of the hemorrhage (calculated, never stored): the engine state
 * is rebuilt from the level of the attention and its measurements, with no data of the patient (no
 * rule of the stage uses them), and any failure of the engine leaves the stage empty (D7-13).
 * Since HU-06 the same reconstruction tells whether the HPP is confirmed, which enables the actions
 * «Reevaluar» and «Historial» of the header (D6-09). Since HU-10 it also tells whether the mark of
 * massive hemorrhage is on (the engine's `hemorragia_masiva`, sticky once set).
 *
 * Since HU-12 it also carries the instant of the confirmation (`t_confirmacion`, which starts the one
 * stopwatch of the attention, N-06) and the milestones of the rules, so the header can show the clock and
 * the next milestone with no event of decision stored.
 *
 * @author Jorge Vidal Orozco
 * @version 1.6.0
 */

import type { Reader } from '../../../core/database/unit-of-work';
import type { MotorPort, MotorState } from '../../../core/motor';
import {
  EMPTY_PATIENT_DATA,
  type Attention,
  type HeaderEvent,
  type HeaderMeasurement,
  type HeaderMilestone,
  type HeaderStage,
  type MeasurementEvent,
  type StartEvent,
} from '../domain';
import { readMilestoneCatalog } from './milestones';
import type { AttentionRepository } from './ports';
import { reconstructState } from './reconstruct-state';
import { isStage } from './severity';

// Una medición guardada con el IC que dan las reglas vigentes (nulo sin reglas).
export type MeasurementFact = {
  readonly event: MeasurementEvent;
  readonly ic: number | null;
};

export type HeaderFacts = {
  readonly attention: Attention;
  readonly events: readonly HeaderEvent[];
  // Las mismas mediciones con su detalle, para el resumen de la atención.
  readonly measurements: readonly MeasurementFact[];
  // Estadio de la hemorragia que dan las reglas con las mediciones guardadas; nulo si no hay.
  readonly stage: HeaderStage | null;
  // HPP confirmada según las reglas con las mediciones guardadas (HU-06).
  readonly confirmed: boolean;
  // Marca de hemorragia masiva según las reglas con las mediciones guardadas (HU-10).
  readonly massive: boolean;
  // Instante de la confirmación según las reglas (HU-12); nulo si la HPP no está confirmada.
  readonly confirmedAt: number | null;
  // Hitos del cronómetro según las reglas (HU-12); vacío sin reglas o sin mediciones.
  readonly milestones: readonly HeaderMilestone[];
};

// Lo que las reglas derivan de las mediciones guardadas para la cabecera.
export type HeaderDerived = {
  readonly stage: HeaderStage | null;
  readonly confirmed: boolean;
  readonly massive: boolean;
  readonly confirmedAt: number | null;
};

const NOT_DERIVED: HeaderDerived = {
  stage: null,
  confirmed: false,
  massive: false,
  confirmedAt: null,
};

export type LoadHeaderFactsDeps = {
  readonly repository: Pick<AttentionRepository, 'find' | 'startEventOf' | 'measurementsOf'>;
  readonly reader: () => Promise<Reader>;
  readonly motor: () => MotorState;
};

// El motor listo o nulo: leerlo nunca debe impedir que la cabecera se arme.
const readyMotor = (motor: () => MotorState): MotorPort | null => {
  try {
    const state = motor();
    return state.status === 'ready' ? state.motor : null;
  } catch {
    return null;
  }
};

const shockIndexOf = (motor: MotorPort | null, event: MeasurementEvent): number | null => {
  if (motor === null) {
    return null;
  }
  try {
    return motor.shockIndex(event.heartRate, event.systolic);
  } catch {
    return null;
  }
};

// Estadio y confirmación de la atención con las reglas vigentes, con UNA reconstrucción. Se
// reconstruye con el nivel y sin datos de la paciente: ninguna regla de estadio ni de confirmación los
// usa. Cualquier fallo del motor lo deja todo vacío.
export const derivedOf = (
  motor: MotorPort | null,
  start: StartEvent | null,
  measurements: readonly MeasurementEvent[],
): HeaderDerived => {
  if (motor === null || start === null || measurements.length === 0) {
    return NOT_DERIVED;
  }
  try {
    const state = reconstructState({
      motor,
      level: start.complexity,
      patient: EMPTY_PATIENT_DATA,
      measurements,
    });
    const stage = state.sesion.estadio_actual;
    const confirmedAt = state.sesion.t_confirmacion;
    return {
      stage: isStage(stage) ? stage : null,
      confirmed: state.sesion.hpp_confirmada === true,
      massive: state.sesion.hemorragia_masiva === true,
      confirmedAt:
        state.sesion.hpp_confirmada === true && typeof confirmedAt === 'number'
          ? confirmedAt
          : null,
    };
  } catch {
    return NOT_DERIVED;
  }
};

// Solo el estadio actual (HU-07).
export const stageOf = (
  motor: MotorPort | null,
  start: StartEvent | null,
  measurements: readonly MeasurementEvent[],
): HeaderStage | null => derivedOf(motor, start, measurements).stage;

// La medición guardada con lo que la cabecera muestra: el IC se recalcula con las reglas vigentes.
export const headerMeasurementOf = (
  event: MeasurementEvent,
  motor: MotorPort | null,
): HeaderMeasurement => ({
  ...event,
  confirmed: true,
  ic: shockIndexOf(motor, event),
  volumeMl: event.bleedingMl,
});

// Null si la atención no existe en este dispositivo.
export const loadHeaderFacts =
  ({ repository, reader, motor }: LoadHeaderFactsDeps) =>
  async (attentionId: string): Promise<HeaderFacts | null> => {
    const source = await reader();
    const attention = await repository.find(source, attentionId);
    if (attention === null) {
      return null;
    }
    const start = await repository.startEventOf(source, attentionId);
    const measurements = await repository.measurementsOf(source, attentionId);
    const engine = measurements.length === 0 ? null : readyMotor(motor);
    const headerMeasurements = measurements.map((event) => headerMeasurementOf(event, engine));
    const derived = derivedOf(engine, start, measurements);
    return {
      attention,
      events: [...(start === null ? [] : [start]), ...headerMeasurements],
      measurements: measurements.map((event, index) => ({
        event,
        ic: headerMeasurements[index]?.ic ?? null,
      })),
      stage: derived.stage,
      confirmed: derived.confirmed,
      massive: derived.massive,
      confirmedAt: derived.confirmedAt,
      milestones:
        engine === null || !derived.confirmed
          ? []
          : readMilestoneCatalog(engine).map((milestone): HeaderMilestone => ({
              minute: milestone.minute,
              label: milestone.intervention,
            })),
    };
  };
