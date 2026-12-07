/**
 * State of P-03 «Evaluación clínica» (HU-03): the form (kept in the draft store so P-04 can give it
 * back), the live shock index, the informative notices of the engine and the review. «Revisar y
 * confirmar» first checks that every typed number can be read; then the rules review it (required
 * fields, TAD below TAS, ranges to confirm, absolute ceilings). Nothing is decided here: every
 * clinical answer comes from the service of the attention.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  formatIC,
  getEvaluationServices,
  isValidIC,
  type AttentionError,
  type EvaluationField,
  type EvaluationRangeWarning,
  type EvaluationServices,
  type HemoglobinView,
  type ReviewResult,
} from '../../atencion';
import { useEvaluationDraftStore } from './evaluation-draft-store';
import {
  draftOfForm,
  EMPTY_FORM,
  FIELD_OF_TEXT,
  firstOnScreen,
  hemoglobinViewOfForm,
  selectChoice,
  setText,
  toggleHemoglobin,
  type ChoiceName,
  type EvaluationForm,
  type TextFieldName,
} from './evaluation-form';
import {
  errorsOfIssues,
  errorsOfUnreadable,
  fieldsOfWarnings,
  type FieldErrors,
} from './evaluation-issues';
import { EVALUATION_TEXTS } from './evaluation-texts';

export type EvaluationFormServices = Pick<
  EvaluationServices,
  'previewShockIndex' | 'showEvaluation' | 'reviewEvaluation'
>;

export type UseEvaluationFormInput = {
  readonly attentionId: string;
  // Usuario de la sesión; null si todavía no se conoce.
  readonly userId: string | null;
  // La revisión pasó: P-03 sigue a P-04.
  readonly onReviewed: () => void;
  // Solo para pruebas: por defecto usa los servicios de la feature `atencion`.
  readonly services?: EvaluationFormServices;
};

export type InfoNotice = { readonly id: string; readonly text: string };

export type EvaluationFormState = {
  readonly form: EvaluationForm;
  readonly errors: FieldErrors;
  // Textos de los errores del motor (MSG-02, MSG-05): se muestran tal cual.
  readonly messages: readonly string[];
  // Avisos de rango (MSG-04) que esperan «Confirmar» o «Corregir».
  readonly rangeWarnings: readonly EvaluationRangeWarning[];
  // Avisos informativos del motor (MSG-06): nunca bloquean.
  readonly infoNotices: readonly InfoNotice[];
  // IC con coma y dos decimales; null sin datos o sin reglas.
  readonly shockIndex: string | null;
  readonly hemoglobin: HemoglobinView;
  readonly rulesUnavailable: boolean;
  readonly reviewing: boolean;
  // Error de la atención o del almacenamiento, con «Reintentar».
  readonly notice: string | null;
  // Sube cada vez que hay que llevar el foco a `focusField`.
  readonly focusSignal: number;
  readonly focusField: EvaluationField | null;
  readonly setText: (name: TextFieldName, value: string) => void;
  readonly select: <Name extends ChoiceName>(name: Name, value: EvaluationForm[Name]) => void;
  readonly toggleHemoglobin: (state: 'UNDER_10' | 'NOT_AVAILABLE') => void;
  readonly submit: () => Promise<void>;
  readonly confirmRanges: () => Promise<void>;
  readonly correctRanges: () => void;
};

const ATTENTION_MESSAGES: Readonly<Record<AttentionError, string>> = {
  ATENCION_NO_ENCONTRADA: EVALUATION_TEXTS.notFound,
  ATENCION_CERRADA: EVALUATION_TEXTS.closed,
  DATOS_PACIENTE_INCOMPLETOS: EVALUATION_TEXTS.patientDataMissing,
  LIMITE_DE_MEDICIONES: EVALUATION_TEXTS.limitReached,
};

const NO_ERRORS: FieldErrors = {};
const NO_MESSAGES: readonly string[] = [];
const NO_WARNINGS: readonly EvaluationRangeWarning[] = [];

export const useEvaluationForm = ({
  attentionId,
  userId,
  onReviewed,
  services,
}: UseEvaluationFormInput): EvaluationFormState => {
  const api = useMemo<EvaluationFormServices>(
    () => services ?? getEvaluationServices(),
    [services],
  );
  const form = useEvaluationDraftStore((state) =>
    state.attentionId === attentionId ? state.form : EMPTY_FORM,
  );
  const [errors, setErrors] = useState<FieldErrors>(NO_ERRORS);
  const [messages, setMessages] = useState<readonly string[]>(NO_MESSAGES);
  const [rangeWarnings, setRangeWarnings] =
    useState<readonly EvaluationRangeWarning[]>(NO_WARNINGS);
  const [reviewUnavailable, setReviewUnavailable] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [focusSignal, setFocusSignal] = useState(0);
  const [focusField, setFocusField] = useState<EvaluationField | null>(null);
  // Doble toque: la bandera se marca antes de que React vuelva a dibujar el botón.
  const inFlight = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    useEvaluationDraftStore.getState().begin(attentionId);
    return () => {
      mounted.current = false;
    };
  }, [attentionId]);

  const reading = useMemo(() => draftOfForm(form), [form]);
  const shown = useMemo(() => api.showEvaluation(reading.draft), [api, reading.draft]);
  const shockValue = api.previewShockIndex(reading.draft.heartRate, reading.draft.systolic);
  const shockIndex = shockValue !== null && isValidIC(shockValue) ? formatIC(shockValue) : null;
  const rulesUnavailable = reviewUnavailable || !shown.ok;

  const goTo = useCallback((fields: readonly EvaluationField[]): void => {
    setFocusField(firstOnScreen(fields));
    setFocusSignal((signal) => signal + 1);
  }, []);

  const resetFeedback = useCallback((): void => {
    setMessages(NO_MESSAGES);
    setRangeWarnings(NO_WARNINGS);
    setNotice(null);
  }, []);

  const edit = useCallback(
    (
      changed: readonly EvaluationField[],
      change: (state: EvaluationForm) => EvaluationForm,
    ): void => {
      useEvaluationDraftStore.getState().update(change);
      setErrors((current) => {
        const next = { ...current };
        for (const field of changed) {
          delete next[field];
        }
        return next;
      });
      resetFeedback();
    },
    [resetFeedback],
  );

  const handleText = useCallback(
    (name: TextFieldName, value: string): void => {
      // TAS y TAD se juzgan juntas (MSG-05): al cambiar una se limpia la marca de las dos.
      const pressure = name === 'systolic' || name === 'diastolic';
      edit(pressure ? ['systolic', 'diastolic'] : [FIELD_OF_TEXT[name]], (state) =>
        setText(state, name, value),
      );
    },
    [edit],
  );

  const handleSelect = useCallback(
    <Name extends ChoiceName>(name: Name, value: EvaluationForm[Name]): void => {
      edit([name], (state) => selectChoice(state, name, value));
    },
    [edit],
  );

  const handleHemoglobin = useCallback(
    (state: 'UNDER_10' | 'NOT_AVAILABLE'): void => {
      edit(['hemoglobinState'], (current) => toggleHemoglobin(current, state));
    },
    [edit],
  );

  const applyReview = useCallback(
    (result: ReviewResult): void => {
      if (result.ok) {
        setErrors(NO_ERRORS);
        onReviewed();
      } else if (result.kind === 'unavailable') {
        setReviewUnavailable(true);
      } else if (result.kind === 'attention') {
        setNotice(ATTENTION_MESSAGES[result.error]);
      } else {
        const found = errorsOfIssues(result.issues);
        setErrors(found);
        setMessages(result.issues.messages);
        setRangeWarnings(result.issues.rangeWarnings);
        goTo([
          ...(Object.keys(found) as EvaluationField[]),
          ...fieldsOfWarnings(result.issues.rangeWarnings),
        ]);
      }
    },
    [goTo, onReviewed],
  );

  const review = useCallback(
    async (confirmations: ReturnType<typeof useEvaluationDraftStore.getState>['confirmations']) => {
      if (inFlight.current) {
        return;
      }
      if (reading.unreadable.length > 0) {
        const found = errorsOfUnreadable(reading.unreadable);
        setErrors(found);
        resetFeedback();
        goTo(Object.keys(found) as EvaluationField[]);
        return;
      }
      inFlight.current = true;
      setReviewing(true);
      setNotice(null);
      try {
        const result = await api.reviewEvaluation({
          attentionId,
          userId: userId ?? '',
          draft: reading.draft,
          confirmations,
        });
        if (mounted.current) {
          applyReview(result);
        }
      } catch {
        if (mounted.current) {
          setNotice(EVALUATION_TEXTS.reviewError);
        }
      } finally {
        inFlight.current = false;
        if (mounted.current) {
          setReviewing(false);
        }
      }
    },
    [api, applyReview, attentionId, goTo, reading, resetFeedback, userId],
  );

  const submit = useCallback(
    (): Promise<void> => review(useEvaluationDraftStore.getState().confirmations),
    [review],
  );

  const confirmRanges = useCallback((): Promise<void> => {
    const store = useEvaluationDraftStore.getState();
    store.confirmRanges(rangeWarnings);
    return review(useEvaluationDraftStore.getState().confirmations);
  }, [rangeWarnings, review]);

  const correctRanges = useCallback((): void => {
    goTo(fieldsOfWarnings(rangeWarnings));
    setRangeWarnings(NO_WARNINGS);
  }, [goTo, rangeWarnings]);

  return {
    form,
    errors,
    messages,
    rangeWarnings,
    infoNotices: shown.ok ? shown.notices : [],
    shockIndex,
    hemoglobin: hemoglobinViewOfForm(form),
    rulesUnavailable,
    reviewing,
    notice,
    focusSignal,
    focusField,
    setText: handleText,
    select: handleSelect,
    toggleHemoglobin: handleHemoglobin,
    submit,
    confirmRanges,
    correctRanges,
  };
};
