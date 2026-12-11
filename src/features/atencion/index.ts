/**
 * Public surface of the attention feature (clinical core): other features and
 * the routes import only from here.
 *
 * @author Jorge Vidal Orozco
 * @version 1.14.0
 */

export {
  ATTENTION_CODE_PATTERN,
  attentionCodeOf,
  COMPLEXITY_LEVELS,
  isComplexityLevel,
  type Attention,
  type ClinicalEvent,
  type ComplexityLevel,
  type HeaderAction,
  type HeaderSyncState,
  type HeaderView,
  type VisitState,
  // Activación del equipo (HU-11): lo que el módulo `manejo` usa del núcleo.
  MAX_LEADER_LENGTH,
  readLeader,
  type Activation,
  type LeaderError,
  actionsForLevel,
  aidsForLevel,
  formatVisitClock,
  formatVisitDateTime,
  type LaneAction,
  // Ayudas de consulta de P-06 (HU-08).
  isShockAid,
  SHOCK_AIDS,
  type ShockAid,
  // Evaluación clínica (HU-03): lo que el módulo `evaluacion` usa del núcleo.
  BLEEDING_METHODS,
  BLEEDING_TIMES,
  CAPILLARY_REFILLS,
  CONSCIOUSNESS_LEVELS,
  EMPTY_DRAFT,
  EMPTY_HEMOGLOBIN_INPUT,
  ENGINE_KEY,
  EVALUATION_CEILINGS,
  formatIC,
  formatTenths,
  hemoglobinStateOf,
  hemoglobinViewOf,
  isValidIC,
  readTenths,
  readWholeNumber,
  SKIN_COLORS,
  toggleHemoglobinState,
  withHemoglobinValue,
  type BleedingMethod,
  type BleedingTime,
  type CapillaryRefill,
  type CeilingIssue,
  type Consciousness,
  type EvaluationDraft,
  type EvaluationField,
  type HemoglobinInput,
  type HemoglobinState,
  type HemoglobinView,
  type NumberReading,
  type RangeConfirmations,
  type SkinColor,
  // Pasos A-B-C del protocolo de estadio (HU-14): lo que el módulo `manejo` usa del núcleo.
  isMedicine,
  MEDICINES,
  MISOPROSTOL_ROUTES,
  STEP_LETTERS,
  TREATMENT_ITEMS,
  type Medicine,
  type MisoprostolRoute,
  type StepLetter,
  type TreatmentItem,
} from './domain';
export type {
  AttentionError,
  CloseResult,
  ConfirmResult,
  DiagnosisView,
  EvaluationInput,
  EvaluationIssues,
  EvaluationRangeWarning,
  HistoryView,
  LoadDiagnosisResult,
  LoadHistoryResult,
  LoadSeverityResult,
  ReevaluationNotice,
  ReviewResult,
  SeverityView,
  ShowResult,
} from './application/clinical-flow-service';
export type {
  ActivationView,
  LoadActivationResult,
  SaveActivationInput,
  SaveActivationResult,
} from './application/activation-service';
export type {
  Diagnosis,
  DiagnosisCriterion,
  DiagnosisNotice,
  DiagnosisNoticeId,
  DiagnosisResult,
} from './application/diagnosis';
export type { Massive, MassiveNotice, MassiveVariant } from './application/massive';
export { DEATH_FACTOR_IDS, readDeathFactors } from './application/death-factors';
export type { DeathFactor, DeathFactorId } from './application/death-factors';
export type { History, HistoryRow, HistoryStep, MeasurementResult } from './application/history';
export type {
  Severity,
  SeverityFindings,
  SeverityNotice,
  SeverityNoticeId,
  Stage,
  StageAssigner,
} from './application/severity';
export type { ContactNotice, ContactNoticeId } from './application/contact-prompt';
export type {
  ContactPrompt,
  LoadContactPromptResult,
  RegisterContactResult,
  RegisteredContact,
} from './application/contact-service';
export type {
  AbcdeItemView,
  AbcdeMarkView,
  AbcdeNotice,
  AbcdeNoticeId,
  AbcdeView,
  LoadAbcdeResult,
  MarkTreatmentInput,
  TreatmentWriteError,
  TreatmentWriteResult,
  VoidTreatmentInput,
} from './application/treatment-service';
export {
  getAbcdeServices,
  getEvaluationServices,
  getManagementServices,
  type AbcdeServices,
  type ContactServices,
  type EvaluationServices,
  type ManagementServices,
} from './infrastructure/attention-services';
export { getRulesEngineVersions, type RulesEngineVersions } from './infrastructure/motor-versions';
export type { OpenAttentionSummary } from './application/open-attentions';
export { AttentionHeader } from './presentation/components/attention-header';
export { AlertSettingsScreen } from './presentation/components/alert-settings-screen';
export { AttentionShell } from './presentation/components/attention-shell';
export { ContactPanel, type ContactPanelProps } from './presentation/components/contact-panel';
export {
  MilestoneTimeline,
  type MilestoneTimelineProps,
} from './presentation/components/milestone-timeline';
export { AttentionSummaryScreen } from './presentation/components/attention-summary-screen';
export { NewAttentionScreen } from './presentation/components/new-attention-screen';
export { PatientDataScreen } from './presentation/components/patient-data-screen';
export { LEVEL_LABELS } from './presentation/header-texts';
export { useOpenAttentions } from './presentation/use-open-attentions';
export { useAttentionReadOnly } from './presentation/read-only-context';
export { useKeyboardInset } from './presentation/use-keyboard-inset';
export { AttentionStack } from './presentation/attention-stack';
export {
  useAttentionStore,
  type AttentionNotice as AttentionNoticeState,
  type ReevaluationOrigin,
} from './presentation/attention-store';
export { isEvaluationRoute, originOf } from './presentation/reevaluation-origin';
