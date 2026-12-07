/**
 * Reconstructs the state of the rules engine from what is saved (D3-05, F2): the level of the
 * attention, the current data of the patient and the saved measurements. It is the only way to run
 * rules: the app never keeps the engine state between screens, it rebuilds it from the events, so the
 * result is the same with or without a network and whatever the order the measurements were saved
 * in (BR-03.11, BR-03.13).
 *
 * Pure: it does not read the clock or the disk and does not change its inputs.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { EstadoSesion, MotorPort } from '../../../core/motor';
import {
  compareEvents,
  engineDataOfMeasurement,
  type ComplexityLevel,
  type EngineData,
  type MeasurementEvent,
  type PatientData,
} from '../domain';

export type ReconstructInput = {
  readonly motor: MotorPort;
  readonly level: ComplexityLevel;
  readonly patient: PatientData;
  readonly measurements: readonly MeasurementEvent[];
};

const ENGINE_LEVEL: Readonly<Record<ComplexityLevel, 'baja' | 'mediana_alta'>> = {
  LOW: 'baja',
  MEDIUM_HIGH: 'mediana_alta',
};

// Datos de la paciente que el motor usa (P-02): fecha `YYYY-MM-DD` y peso en kg. Sin nombre ni documento.
export const patientEngineData = (patient: PatientData): EngineData => ({
  fecha_nacimiento: patient.birthDate,
  peso: patient.weightTenthsKg === null ? null : patient.weightTenthsKg / 10,
});

// Estado después de reaplicar cada medición con su hora y sus datos, listo para una evaluación nueva.
export const reconstructState = ({
  motor,
  level,
  patient,
  measurements,
}: ReconstructInput): EstadoSesion => {
  const ordered = [...measurements].sort(compareEvents);
  const patientData = patientEngineData(patient);
  let state = motor.newSession({
    pantalla: 'P-03',
    ahora: ordered[0]?.occurredAt ?? null,
    datos: patientData,
    sesion: { nivel: ENGINE_LEVEL[level] },
  });
  for (const [index, event] of ordered.entries()) {
    const result = motor.evaluate(
      {
        ...state,
        pantalla: 'P-04',
        ahora: event.occurredAt,
        datos: { ...patientData, ...engineDataOfMeasurement(event) },
      },
      'P-04',
      'confirmar',
      { registrarHistorial: false },
    );
    // Cada medición guardada debe volver a registrarse: si no, las reglas ya no explican lo guardado.
    if (result.estado.mediciones.length !== index + 1) {
      throw new Error('A saved measurement could not be replayed with the current rules');
    }
    state = result.estado;
  }
  return state;
};
