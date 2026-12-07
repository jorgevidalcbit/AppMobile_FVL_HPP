/**
 * Reads what the provisional summary of an attention needs: its code, its level, whether it is
 * closed, the basic data of the patient (HU-02), the last confirmed evaluation (HU-03) and the
 * result of the diagnosis (HU-04, only with the user: the service hides an attention of another
 * user). It reads once when it opens and each time `refreshKey` changes.
 *
 * @author Jorge Vidal Orozco
 * @version 1.3.0
 */

import { useEffect, useState } from 'react';

import type { DiagnosisCriterion, DiagnosisResult } from '../application/diagnosis';
import {
  attentionCodeOf,
  compareEvents,
  formatIC,
  isOpen,
  isValidIC,
  levelOf,
  type ComplexityLevel,
} from '../domain';
import type { MeasurementFact } from '../application/header-facts';
import { getAttentionServices } from '../infrastructure/attention-services';

export type PatientSummary = {
  readonly birthDate: string | null;
  readonly ageYears: number | null;
  readonly weightTenthsKg: number | null;
  // Una atención cerrada no se edita.
  readonly editable: boolean;
};

// La última evaluación confirmada y cuántas hay (el resumen no las edita).
export type EvaluationSummary = {
  readonly count: number;
  readonly occurredAt: number;
  readonly offsetMin: number;
  readonly bleedingMl: number;
  readonly systolic: number;
  readonly diastolic: number;
  readonly heartRate: number;
  // «1,33»; null si no hay reglas válidas para calcularlo.
  readonly shockIndex: string | null;
};

// El resultado del diagnóstico que el resumen dice: lo calcula el servicio, aquí solo se lee.
export type DiagnosisSummary = {
  readonly result: DiagnosisResult;
  readonly criterion: DiagnosisCriterion | null;
};

export type AttentionSummary = {
  readonly attentionId: string;
  readonly code: string;
  readonly level: ComplexityLevel | null;
  readonly closed: boolean;
  readonly patient: PatientSummary;
  // null mientras no se haya confirmado ninguna evaluación.
  readonly evaluation: EvaluationSummary | null;
  // null sin evaluaciones, sin reglas o sin poder leerlo.
  readonly diagnosis: DiagnosisSummary | null;
};

// La última por hora (y luego por identificador): el orden en que se guardaron no cambia el resultado.
export const evaluationSummaryOf = (
  facts: readonly MeasurementFact[],
): EvaluationSummary | null => {
  const last = [...facts].sort((first, second) => compareEvents(first.event, second.event)).pop();
  if (last === undefined) {
    return null;
  }
  const { event, ic } = last;
  return {
    count: facts.length,
    occurredAt: event.occurredAt,
    offsetMin: event.offsetMin,
    bleedingMl: event.bleedingMl,
    systolic: event.systolic,
    diastolic: event.diastolic,
    heartRate: event.heartRate,
    shockIndex: ic !== null && isValidIC(ic) ? formatIC(ic) : null,
  };
};

const NO_PATIENT_DATA: PatientSummary = {
  birthDate: null,
  ageYears: null,
  weightTenthsKg: null,
  editable: true,
};

export type AttentionSummaryState =
  | { readonly status: 'loading' }
  | { readonly status: 'not-found' }
  | { readonly status: 'ready'; readonly summary: AttentionSummary };

export const useAttentionSummary = (
  attentionId: string,
  refreshKey = '',
  userId: string | null = null,
): AttentionSummaryState => {
  const [state, setState] = useState<AttentionSummaryState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    const services = getAttentionServices();
    // El resultado nunca impide mostrar el resumen: si no se puede leer, no se dice.
    const diagnosis: Promise<DiagnosisSummary | null> =
      userId === null
        ? Promise.resolve(null)
        : services
            .loadDiagnosis(attentionId, userId)
            .then((result) =>
              result.ok && result.view.diagnosis !== null
                ? {
                    result: result.view.diagnosis.result,
                    criterion: result.view.diagnosis.criterion,
                  }
                : null,
            )
            .catch(() => null);
    Promise.all([
      services.loadHeaderFacts(attentionId),
      services.loadPatientData(attentionId),
      diagnosis,
    ])
      .then(([facts, patient, diagnosisSummary]) => {
        if (!active) {
          return;
        }
        setState(
          facts === null
            ? { status: 'not-found' }
            : {
                status: 'ready',
                summary: {
                  attentionId,
                  code: attentionCodeOf(facts.attention.attentionId),
                  level: levelOf(facts.events),
                  closed: !isOpen(facts.attention),
                  evaluation: evaluationSummaryOf(facts.measurements),
                  diagnosis: diagnosisSummary,
                  patient:
                    patient === null
                      ? NO_PATIENT_DATA
                      : {
                          birthDate: patient.data.birthDate,
                          ageYears: patient.ageYears,
                          weightTenthsKg: patient.data.weightTenthsKg,
                          editable: patient.editable,
                        },
                },
              },
        );
      })
      // Si la base no abre, se dice lo mismo que si no existiera: no hay nada que mostrar.
      .catch(() => {
        if (active) {
          setState({ status: 'not-found' });
        }
      });
    return () => {
      active = false;
    };
  }, [attentionId, refreshKey, userId]);

  return state;
};
