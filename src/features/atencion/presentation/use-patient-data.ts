/**
 * State of P-02 «Datos de la paciente»: it loads the saved data, keeps the form (see
 * `patient-data-form.ts`), shows the age while the date is typed, and saves once per confirmed tap
 * of «Continuar». A failed save keeps what was typed so it can be retried; a warning of range waits
 * for «Confirmar» or «Corregir» before anything is saved (VAL-04).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.1
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { createClock, type Clock } from '../../../core/runtime/clock';
import type {
  PatientDataView,
  SavePatientDataInput,
  SavePatientDataResult,
} from '../application/patient-data-service';
import { formatVisitDateTime, localDateOf, type RangeWarning } from '../domain';
import { getAttentionServices } from '../infrastructure/attention-services';
import { useAttentionStore } from './attention-store';
import { saveErrorMessage } from './attention-texts';
import {
  confirmPending,
  decideSubmit,
  dismissPending,
  editField,
  initialForm,
  liveAge,
  type FieldName,
  type FormErrors,
  type FormFields,
  type FormState,
  type SaveData,
} from './patient-data-form';
import { PATIENT_TEXTS } from './patient-texts';

export type LoadPatientDataFn = (attentionId: string) => Promise<PatientDataView | null>;
export type SavePatientDataFn = (
  input: SavePatientDataInput,
  afterSave?: () => void,
) => Promise<SavePatientDataResult>;

export type UsePatientDataInput = {
  readonly attentionId: string;
  // Usuario de la sesión; null si todavía no se conoce.
  readonly userId: string | null;
  // Se llama después de guardar (o de confirmar que no había cambios).
  readonly onSaved: () => void;
  // Pide una pasada de sincronización; se invoca después de guardar.
  readonly requestSync?: () => void;
  readonly clock?: Clock;
  // Solo para pruebas: por defecto usan el servicio de la feature.
  readonly load?: LoadPatientDataFn;
  readonly save?: SavePatientDataFn;
};

export type PatientDataState = {
  readonly status: 'loading' | 'not-found' | 'ready';
  // Una atención cerrada solo se lee.
  readonly readOnly: boolean;
  readonly fields: FormFields;
  readonly errors: FormErrors;
  // Sube cada vez que hay que llevar el foco a `focusField`.
  readonly focusSignal: number;
  readonly focusField: FormState['focusField'];
  readonly ageYears: number | null;
  // Fecha y hora de la visita ya formateadas (`dd/mm/aaaa hh:mm`); nulo mientras no se lee la atención.
  readonly visitDateTime: string | null;
  readonly pending: readonly RangeWarning[];
  readonly submitting: boolean;
  readonly saveError: string | null;
  readonly setField: (name: FieldName, value: string) => void;
  readonly submit: () => Promise<void>;
  readonly confirm: () => Promise<void>;
  readonly correct: () => void;
};

const defaultLoad: LoadPatientDataFn = (attentionId) =>
  getAttentionServices().loadPatientData(attentionId);
const defaultSave: SavePatientDataFn = (input, afterSave) =>
  getAttentionServices().savePatientData(input, afterSave);
const defaultClock: Clock = createClock();

const EMPTY_FORM = initialForm({ birthDate: null, weightTenthsKg: null });

export const usePatientData = ({
  attentionId,
  userId,
  onSaved,
  requestSync,
  clock = defaultClock,
  load = defaultLoad,
  save = defaultSave,
}: UsePatientDataInput): PatientDataState => {
  const [status, setStatus] = useState<PatientDataState['status']>('loading');
  const [view, setView] = useState<PatientDataView | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Doble toque: la bandera se marca antes de que React vuelva a dibujar el botón.
  const inFlight = useRef(false);
  const mounted = useRef(true);
  // La lectura se hace una vez por atención: una función nueva en cada dibujo no la repite.
  const loadRef = useRef(load);

  // El valor de la referencia se pone en un efecto (nunca al dibujar); va antes del efecto que lee.
  useEffect(() => {
    loadRef.current = load;
  });

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    loadRef
      .current(attentionId)
      .then((loaded) => {
        if (!active) {
          return;
        }
        if (loaded === null) {
          setStatus('not-found');
          return;
        }
        setView(loaded);
        setForm(initialForm(loaded.data));
        setStatus('ready');
      })
      // Si la base no abre, se dice lo mismo que si no existiera: no hay nada que mostrar.
      .catch(() => {
        if (active) {
          setStatus('not-found');
        }
      });
    return () => {
      active = false;
    };
  }, [attentionId]);

  const context = useCallback(
    () =>
      view === null
        ? null
        : { today: localDateOf(clock.now(), clock.offsetMinutes()), visitDate: view.visitDate },
    [clock, view],
  );

  const persist = useCallback(
    async (data: SaveData): Promise<void> => {
      inFlight.current = true;
      setSubmitting(true);
      setSaveError(null);
      try {
        const result = await save({ attentionId, data, userId: userId ?? '' }, requestSync);
        if (result.ok) {
          // El inicio vuelve a leer su lista de atenciones abiertas.
          useAttentionStore.getState().touchList();
          onSaved();
        } else if (mounted.current) {
          setSaveError(
            result.error === 'ATENCION_CERRADA' ? PATIENT_TEXTS.closed : PATIENT_TEXTS.notFound,
          );
        }
      } catch (error) {
        if (mounted.current) {
          setSaveError(saveErrorMessage(error));
        }
      } finally {
        inFlight.current = false;
        if (mounted.current) {
          setSubmitting(false);
        }
      }
    },
    [attentionId, onSaved, requestSync, save, userId],
  );

  const decide = useCallback(
    async (state: FormState): Promise<void> => {
      const current = context();
      if (current === null) {
        return;
      }
      const decision = decideSubmit(state, current);
      setForm(decision.state);
      if (decision.kind === 'save') {
        await persist(decision.data);
      }
    },
    [context, persist],
  );

  const submit = useCallback(async (): Promise<void> => {
    if (inFlight.current || status !== 'ready' || view?.editable !== true) {
      return;
    }
    await decide(form);
  }, [decide, form, status, view]);

  const confirm = useCallback(async (): Promise<void> => {
    if (inFlight.current || status !== 'ready' || view?.editable !== true) {
      return;
    }
    await decide(confirmPending(form));
  }, [decide, form, status, view]);

  const correct = useCallback((): void => {
    setForm((state) => dismissPending(state));
  }, []);

  const setField = useCallback((name: FieldName, value: string): void => {
    setSaveError(null);
    setForm((state) => editField(state, name, value));
  }, []);

  const ageYears = useMemo(() => {
    const current = context();
    return current === null ? null : liveAge(form, current);
  }, [context, form]);

  return {
    status,
    readOnly: view !== null && !view.editable,
    fields: form.fields,
    errors: form.errors,
    focusSignal: form.errorCount,
    focusField: form.focusField,
    ageYears,
    visitDateTime: view === null ? null : formatVisitDateTime(view.visitAt, view.visitOffsetMin),
    pending: form.pending,
    submitting,
    saveError,
    setField,
    submit,
    confirm,
    correct,
  };
};
