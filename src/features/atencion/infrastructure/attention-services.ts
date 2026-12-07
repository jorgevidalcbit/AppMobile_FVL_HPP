/**
 * Composition of the attention services over the local database of the offline feature. Built the
 * first time it is asked for, so opening the app does not open the database.
 *
 * @author Jorge Vidal Orozco
 * @version 1.11.0
 */

import type { Reader, UnitOfWork } from '../../../core/database/unit-of-work';
import { getMotorProvider, type MotorState } from '../../../core/motor';
import { createClock, type Clock } from '../../../core/runtime/clock';
import { createIdGenerator, type IdGenerator } from '../../../core/runtime/id-generator';
import { createSha256, type Sha256 } from '../../../core/runtime/sha256';
import { getOfflineServices } from '../../offline';
import { createActivationService, type ActivationService } from '../application/activation-service';
import { createContactService, type ContactService } from '../application/contact-service';
import { createTreatmentService, type TreatmentService } from '../application/treatment-service';
import { createMilestoneService, type MilestoneService } from '../application/milestone-service';
import type { MilestoneNotifier, MilestoneRepository } from '../application/milestone-ports';
import { createAttentionService, type AttentionService } from '../application/attention-service';
import {
  createClinicalFlowService,
  type ClinicalFlowService,
} from '../application/clinical-flow-service';
import { loadHeaderFacts, type HeaderFacts } from '../application/header-facts';
import { listOpenAttentions, type OpenAttentionSummary } from '../application/open-attentions';
import {
  createPatientDataService,
  type PatientDataService,
} from '../application/patient-data-service';
import type { AttentionRepository, ChangeRecorder } from '../application/ports';
import { createChangePreparer, createUpdatePreparer } from './attention-change';
import {
  createNoopMilestoneNotifier,
  createExpoMilestoneNotifier,
} from './expo-milestone-notifier';
import { createSqliteAttentionRepository } from './sqlite-attention-repository';
import { createSqliteMilestoneRepository } from './sqlite-milestone-repository';

export type AttentionServices = {
  // Null si la atención no existe en este dispositivo.
  readonly loadHeaderFacts: (attentionId: string) => Promise<HeaderFacts | null>;
  readonly start: AttentionService['start'];
  // Datos básicos de la paciente (HU-02): guardar con auditoría y leer los vigentes con la edad.
  readonly savePatientData: PatientDataService['save'];
  readonly loadPatientData: PatientDataService['load'];
  // Evaluación clínica (HU-03): IC en vivo, avisos informativos, revisar y confirmar. Solo estas
  // funciones hablan con el motor de reglas; las pantallas no deciden nada clínico.
  readonly previewShockIndex: ClinicalFlowService['previewShockIndex'];
  readonly showEvaluation: ClinicalFlowService['showEvaluation'];
  readonly reviewEvaluation: ClinicalFlowService['review'];
  readonly confirmEvaluation: ClinicalFlowService['confirm'];
  // Resultado del diagnóstico (HU-04): se calcula con las mediciones guardadas y se puede cerrar la
  // atención cuando el resultado es «No cumple».
  readonly loadDiagnosis: ClinicalFlowService['loadDiagnosis'];
  // Estadio de la hemorragia (HU-07): se calcula con las mediciones guardadas.
  readonly loadSeverity: ClinicalFlowService['loadSeverity'];
  readonly loadHistory: ClinicalFlowService['loadHistory'];
  readonly closeAttention: ClinicalFlowService['closeAttention'];
  // Activación del equipo (HU-11): leer y guardar el líder y el «Hecho» de las posiciones.
  readonly loadActivation: ActivationService['load'];
  readonly saveActivation: ActivationService['save'];
  // Contacto con el Hospital Padrino (HU-13): leer el aviso de P-05 o P-07 y registrar «Hecho».
  readonly loadContactPrompt: ContactService['loadPrompt'];
  readonly registerContact: ContactService['register'];
  // Pasos A-B-C del protocolo de estadio (HU-14, P-08): leer la pantalla, registrar «Hecho» y corregir.
  readonly loadAbcde: TreatmentService['load'];
  readonly markTreatment: TreatmentService['mark'];
  readonly voidTreatment: TreatmentService['voidMark'];
  // Cronómetro y avisos de hitos (HU-12): estado del dispositivo, no clínico y no sincronizado.
  readonly milestones: MilestoneService;
  // Atenciones abiertas del usuario, la más reciente primero.
  readonly listOpen: (userId: string, limit?: number) => Promise<readonly OpenAttentionSummary[]>;
};

export type AttentionServicesDeps = {
  readonly reader: () => Promise<Reader>;
  readonly repository: AttentionRepository;
  readonly unitOfWork: UnitOfWork;
  readonly recordChange: ChangeRecorder;
  readonly ids: IdGenerator;
  readonly clock: Clock;
  readonly hasher: Sha256;
  // El motor se pide cuando hace falta: carga y valida las reglas la primera vez, no al abrir la app.
  readonly motor: () => MotorState;
  // Avisos de hitos (HU-12). Sin ellos: base del dispositivo, sin notificaciones del sistema y `performance.now`.
  readonly milestoneRepository?: MilestoneRepository;
  readonly notifier?: MilestoneNotifier;
  readonly monotonic?: () => number;
};

export const createAttentionServices = (deps: AttentionServicesDeps): AttentionServices => {
  const service = createAttentionService({
    unitOfWork: deps.unitOfWork,
    repository: deps.repository,
    prepareChange: createChangePreparer(deps.hasher),
    recordChange: deps.recordChange,
    ids: deps.ids,
    clock: deps.clock,
  });
  const patientData = createPatientDataService({
    unitOfWork: deps.unitOfWork,
    repository: deps.repository,
    reader: deps.reader,
    prepareUpdate: createUpdatePreparer(deps.hasher),
    recordChange: deps.recordChange,
    ids: deps.ids,
    clock: deps.clock,
  });
  const flow = createClinicalFlowService({
    unitOfWork: deps.unitOfWork,
    repository: deps.repository,
    reader: deps.reader,
    prepareUpdate: createUpdatePreparer(deps.hasher),
    recordChange: deps.recordChange,
    ids: deps.ids,
    clock: deps.clock,
    motor: deps.motor,
  });
  const activation = createActivationService({
    unitOfWork: deps.unitOfWork,
    repository: deps.repository,
    reader: deps.reader,
    prepareUpdate: createUpdatePreparer(deps.hasher),
    recordChange: deps.recordChange,
    ids: deps.ids,
    clock: deps.clock,
  });
  const contact = createContactService({
    unitOfWork: deps.unitOfWork,
    repository: deps.repository,
    reader: deps.reader,
    prepareUpdate: createUpdatePreparer(deps.hasher),
    recordChange: deps.recordChange,
    ids: deps.ids,
    clock: deps.clock,
    motor: deps.motor,
  });
  const treatment = createTreatmentService({
    unitOfWork: deps.unitOfWork,
    repository: deps.repository,
    reader: deps.reader,
    prepareUpdate: createUpdatePreparer(deps.hasher),
    recordChange: deps.recordChange,
    ids: deps.ids,
    clock: deps.clock,
    motor: deps.motor,
  });
  const milestones = createMilestoneService({
    unitOfWork: deps.unitOfWork,
    repository: deps.milestoneRepository ?? createSqliteMilestoneRepository(),
    reader: deps.reader,
    clock: deps.clock,
    ids: deps.ids,
    motor: deps.motor,
    notifier: deps.notifier ?? createNoopMilestoneNotifier(),
    monotonic: deps.monotonic ?? (() => performance.now()),
  });
  return {
    loadHeaderFacts: loadHeaderFacts(deps),
    start: service.start,
    savePatientData: patientData.save,
    loadPatientData: patientData.load,
    previewShockIndex: flow.previewShockIndex,
    showEvaluation: flow.showEvaluation,
    reviewEvaluation: flow.review,
    confirmEvaluation: flow.confirm,
    loadDiagnosis: flow.loadDiagnosis,
    loadSeverity: flow.loadSeverity,
    loadHistory: flow.loadHistory,
    // Al cerrar la atención el cronómetro se detiene y se cancelan las notificaciones pendientes (CA-12.13).
    closeAttention: (input, afterSave) =>
      flow.closeAttention(input, () => {
        void milestones.stop(input.attentionId);
        afterSave?.();
      }),
    loadActivation: activation.load,
    saveActivation: activation.save,
    loadContactPrompt: contact.loadPrompt,
    registerContact: contact.register,
    loadAbcde: treatment.load,
    markTreatment: treatment.mark,
    voidTreatment: treatment.voidMark,
    milestones,
    listOpen: listOpenAttentions(deps),
  };
};

// Lo único de la evaluación que otro módulo puede llamar (HU-03): el IC en vivo, los avisos
// informativos, revisar y confirmar. El módulo `evaluacion` no conoce el motor ni la base.
// Lo que el aviso de contacto con el Hospital Padrino necesita (HU-13); lo usan P-05 y P-07.
export type ContactServices = Pick<AttentionServices, ContactServiceKeys>;
type ContactServiceKeys = 'loadContactPrompt' | 'registerContact';

export type EvaluationServices = Pick<
  AttentionServices,
  | 'previewShockIndex'
  | 'showEvaluation'
  | 'reviewEvaluation'
  | 'confirmEvaluation'
  | 'loadDiagnosis'
  | 'loadSeverity'
  | 'loadHistory'
  | 'closeAttention'
  | ContactServiceKeys
>;

// Lo único del manejo que otro módulo puede llamar (HU-11): leer y guardar la activación del equipo.
// El módulo `manejo` no conoce el motor ni la base.
export type ManagementServices = Pick<
  AttentionServices,
  'loadActivation' | 'saveActivation' | ContactServiceKeys
>;

// Lo único de los pasos A-B-C que otro módulo puede llamar (HU-14): leer P-08, registrar «Hecho» y corregir.
export type AbcdeServices = Pick<
  AttentionServices,
  'loadAbcde' | 'markTreatment' | 'voidTreatment'
>;

let instance: AttentionServices | null = null;

export const getAttentionServices = (): AttentionServices => {
  if (instance === null) {
    const offline = getOfflineServices();
    instance = createAttentionServices({
      reader: () => offline.reader(),
      repository: createSqliteAttentionRepository(),
      unitOfWork: offline.unitOfWork,
      recordChange: offline.recordChange,
      ids: createIdGenerator(),
      clock: createClock(),
      hasher: createSha256(),
      motor: () => getMotorProvider().get(),
      notifier: createExpoMilestoneNotifier(),
    });
  }
  return instance;
};

export const getEvaluationServices = (): EvaluationServices => {
  const services = getAttentionServices();
  return {
    previewShockIndex: services.previewShockIndex,
    showEvaluation: services.showEvaluation,
    reviewEvaluation: services.reviewEvaluation,
    confirmEvaluation: services.confirmEvaluation,
    loadDiagnosis: services.loadDiagnosis,
    loadSeverity: services.loadSeverity,
    loadHistory: services.loadHistory,
    closeAttention: services.closeAttention,
    loadContactPrompt: services.loadContactPrompt,
    registerContact: services.registerContact,
  };
};

export const getManagementServices = (): ManagementServices => {
  const services = getAttentionServices();
  return {
    loadActivation: services.loadActivation,
    saveActivation: services.saveActivation,
    loadContactPrompt: services.loadContactPrompt,
    registerContact: services.registerContact,
  };
};

export const getAbcdeServices = (): AbcdeServices => {
  const services = getAttentionServices();
  return {
    loadAbcde: services.loadAbcde,
    markTreatment: services.markTreatment,
    voidTreatment: services.voidTreatment,
  };
};
