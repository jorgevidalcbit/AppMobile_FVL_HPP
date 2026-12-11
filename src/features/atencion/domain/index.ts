/**
 * Domain of the clinical core of an attention: aggregate, complexity level,
 * attention code and immutable events. Pure code, no dependencies.
 *
 * @author Jorge Vidal Orozco
 * @version 1.8.0
 */

export {
  INITIAL_STEP,
  PATIENT_DATA_NEXT_STEP,
  stepAfterPatientData,
  isConsistentAttention,
  isOpen,
  MAX_STEP_LENGTH,
  newAttention,
  operationFor,
  type Attention,
  type NewAttentionInput,
  type ServerConflict,
} from './attention';
export { ATTENTION_CODE_PATTERN, attentionCodeOf, isUuid } from './attention-code';
export {
  CLOSED_STEP,
  closureOf,
  NOT_MET_CLOSE_REASON,
  type Closure,
  type ClosureInput,
} from './closure';
export {
  AUDITED_FIELDS,
  auditedValuesOf,
  changesBetween,
  compareAuditEntries,
  EMPTY_PATIENT_DATA,
  isAuditedField,
  MAX_AUDIT_VALUE_LENGTH,
  replayAudit,
  type AuditedChange,
  type AuditedField,
  type AuditEntry,
  type PatientData,
} from './audit-entry';
export {
  CLINICAL_EVENT_CLASSES,
  compareEvents,
  isVisitState,
  MAX_CORRECTION_REASON_LENGTH,
  newMeasurementEvent,
  newStartCorrection,
  newStartEvent,
  START_REASON_DATA_CHANGE,
  START_REASON_INITIAL_DATA,
  VISIT_STATES,
  type ClinicalEvent,
  type ClinicalEventClass,
  type MeasurementEvent,
  type NewMeasurementInput,
  type NewStartCorrectionInput,
  type NewStartEventInput,
  type StartEvent,
  type VisitState,
  type VisitStateChange,
} from './clinical-event';
export {
  COMPLEXITY_LEVELS,
  fromServerComplexity,
  isComplexityLevel,
  toServerComplexity,
  type ComplexityLevel,
  type ServerComplexity,
} from './complexity-level';
export { formatIC, IC_MAX, IC_MIN, isValidIC, parseIC } from './format-ic';
export {
  EMPTY_DRAFT,
  formatTenths,
  isCompleteDraft,
  readTenths,
  readWholeNumber,
  type CompleteDraft,
  type EvaluationDraft,
  type EvaluationField,
  type NumberReading,
  type RangeConfirmations,
} from './evaluation-draft';
export {
  CEILING_FIELDS,
  ceilingIssuesOf,
  EVALUATION_CEILINGS,
  MAX_MEASUREMENTS,
  MAX_RULES_VERSION_LENGTH,
  type Ceiling,
  type CeilingField,
  type CeilingIssue,
} from './evaluation-limits';
export {
  draftOfMeasurement,
  ENGINE_KEY,
  engineDataOfDraft,
  engineDataOfMeasurement,
  fieldOfEngineKey,
  type EngineData,
} from './evaluation-engine-data';
export {
  EMPTY_HEMOGLOBIN_INPUT,
  HEMOGLOBIN_UNDER_10_TENTHS,
  hemoglobinStateOf,
  hemoglobinViewOf,
  toggleHemoglobinState,
  withHemoglobinValue,
  type HemoglobinInput,
  type HemoglobinView,
} from './hemoglobin';
export {
  BLEEDING_METHODS,
  BLEEDING_TIMES,
  CAPILLARY_REFILLS,
  CONSCIOUSNESS_LEVELS,
  HEMOGLOBIN_STATES,
  isBleedingMethod,
  isBleedingTime,
  isCapillaryRefill,
  isConsciousness,
  isHemoglobinState,
  isSkinColor,
  SKIN_COLORS,
  type BleedingMethod,
  type BleedingTime,
  type CapillaryRefill,
  type Consciousness,
  type HemoglobinState,
  type SkinColor,
} from './measurement-fields';
export { headOfStartChain, MAX_START_EVENTS, patientDataOf } from './start-chain';
export {
  AGE_MAX_YEARS,
  AGE_MIN_YEARS,
  ageInYears,
  BIRTH_YEAR_MIN,
  birthDateInputOf,
  compareDates,
  formatWeight,
  isRealDate,
  localDateOf,
  parseIsoDate,
  readBirthDate,
  readWeight,
  toIsoDate,
  validatePatientData,
  WEIGHT_HARD_MAX_TENTHS,
  WEIGHT_MAX_TENTHS,
  WEIGHT_MIN_TENTHS,
  type BirthDateInput,
  type BirthDateReading,
  type FieldError,
  type LocalDate,
  type PatientDataContext,
  type PatientDataInput,
  type PatientDataValidation,
  type RangeWarning,
  type WeightReading,
} from './patient-data';
export {
  AVAILABLE_HEADER_ACTIONS,
  buildHeader,
  HEADER_ACTIONS,
  levelOf,
  type BuildHeaderInput,
  type DecisionEvent,
  type HeaderAction,
  type HeaderEvent,
  type HeaderMilestone,
  type HeaderStage,
  type HeaderStopwatch,
  type HeaderSyncState,
  type HeaderView,
  type HeaderMeasurement,
} from './header-view';
export {
  COMPACT_FONT_SCALE,
  COMPACT_HEIGHT_DP,
  isCompactHeader,
  type ScreenMetrics,
} from './header-layout';
export { actionsForLevel, LANE_ACTIONS, type LaneAction } from './lane-actions';
export { formatVisitClock, formatVisitDateTime } from './visit-time';
export { currentUterineToneOf, uterineToneHistoryOf, type UterineToneRecord } from './uterine-tone';
