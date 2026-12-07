/**
 * Route tests of the attention flow with the real route files: «Iniciar atención» opens P-01, MSG-01
 * keeps the user there, a chosen level starts the attention and replaces the route with P-02 «Datos
 * de la paciente», the first capture leads to the clinical evaluation (P-03, D3-19) while editing
 * goes back to the summary, the summary shows the lane of that level, an attention without a date
 * of birth goes to P-02 first and the summary edits the data with «?modo=editar». The evaluation
 * goes P-03 → P-04 → P-05 on top of the summary, with «Corregir datos» giving the draft back and
 * «Volver» throwing it away; P-05 (HU-04) opens a new evaluation, the severity or the closing of the
 * attention, and the summary opens it; P-06 (HU-07) shows the stage under the same header, opens the
 * management P-07 (HU-11) and comes back (CA-01.1 to CA-01.8, CA-02.1, CA-02.6, CA-02.7, CA-03.9 to
 * CA-03.12, CA-04.8, CA-04.9, CA-04.12, CA-07.9, D7-13, R-NAV-01). A reevaluation (HU-06) goes back to the screen it started from and says
 * MSG-12 or MSG-11 under the header, or opens the management when the stage went up; the history
 * P-13 opens on top of any screen of the attention and comes back (E-09).
 *
 * @author Jorge Vidal Orozco
 * @version 1.6.0
 */

import { act, fireEvent, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import type { ReactElement } from 'react';
import { Text } from 'react-native';

import AttentionStackLayout from '../../app/atencion/_layout';
import AttentionLayout from '../../app/atencion/[id]/_layout';
import EvaluationRoute from '../../app/atencion/[id]/evaluacion';
import EvaluationSummaryRoute from '../../app/atencion/[id]/evaluacion/resumen';
import HistoryRoute from '../../app/atencion/[id]/historial';
import AttentionSummaryRoute from '../../app/atencion/[id]/index';
import AbcdeRoute from '../../app/atencion/[id]/abcde';
import AidRoute from '../../app/atencion/[id]/ayuda';
import ControlRoute from '../../app/atencion/[id]/control';
import ManagementRoute from '../../app/atencion/[id]/manejo';
import PatientDataRoute from '../../app/atencion/[id]/paciente';
import DiagnosisRoute from '../../app/atencion/[id]/resultado';
import SeverityRoute from '../../app/atencion/[id]/severidad';
import NewAttentionRoute from '../../app/atencion/nueva';
import type {
  ActivationView,
  LoadActivationResult,
  SaveActivationInput,
  SaveActivationResult,
} from '../../src/features/atencion/application/activation-service';
import type { StartAttentionResult } from '../../src/features/atencion/application/attention-service';
import type {
  CloseInput,
  CloseResult,
  ConfirmResult,
  EvaluationInput,
  LoadDiagnosisResult,
  LoadHistoryResult,
  LoadSeverityResult,
  ReviewResult,
} from '../../src/features/atencion/application/clinical-flow-service';
import type { HeaderFacts } from '../../src/features/atencion/application/header-facts';
import type {
  MarkTreatmentInput,
  VoidTreatmentInput,
} from '../../src/features/atencion/application/treatment-service';
import type {
  PatientDataView,
  SavePatientDataInput,
  SavePatientDataResult,
} from '../../src/features/atencion/application/patient-data-service';
import { useAttentionStore } from '../../src/features/atencion/presentation/attention-store';
import { useAuthStore } from '../../src/features/authentication/presentation/auth-store';
import { useEvaluationDraftStore } from '../../src/features/evaluacion/presentation/evaluation-draft-store';
import { createOutboxStatusChannel } from '../../src/features/offline/application/outbox-status-channel';
import { confirmedDiagnosis, notMetDiagnosis, viewOf } from '../support/diagnosis-views';
import { historyViewOf } from '../support/history-views';
import { createFakeAbcde, type FakeAbcde } from '../support/abcde-views';
import { activationViewOf, DONE_AT, DONE_CLOCK } from '../support/management-views';
import { USER } from '../support/fakes';
import { completeDraft, measurementFor } from '../support/measurement-fixtures';
import { emptyPatientView, filledPatientView } from '../support/patient-fixtures';
import { severityViewOf, stageThreeSeverity, stageTwoSeverity } from '../support/severity-views';
import {
  closedAttention,
  HEADER_ATTENTION_ID,
  openAttention,
  startEvent,
} from '../support/header-fixtures';

type StartInput = { readonly level: unknown; readonly userId: string };

const mockStart = jest.fn<Promise<StartAttentionResult>, [StartInput, (() => void)?]>();
const mockLoad = jest.fn<Promise<HeaderFacts | null>, [string]>();
const mockLoadPatient = jest.fn<Promise<PatientDataView | null>, [string]>();
const mockSavePatient = jest.fn<
  Promise<SavePatientDataResult>,
  [SavePatientDataInput, (() => void)?]
>();
const mockReview = jest.fn<Promise<ReviewResult>, [EvaluationInput]>();
const mockConfirmEvaluation = jest.fn<Promise<ConfirmResult>, [EvaluationInput, (() => void)?]>();
const mockLoadDiagnosis = jest.fn<Promise<LoadDiagnosisResult>, [string, string]>();
const mockLoadSeverity = jest.fn<Promise<LoadSeverityResult>, [string, string]>();
const mockLoadHistory = jest.fn<Promise<LoadHistoryResult>, [string, string]>();
const mockClose = jest.fn<Promise<CloseResult>, [CloseInput, (() => void)?]>();
const mockLoadActivation = jest.fn<Promise<LoadActivationResult>, [string, string]>();
const mockSaveActivation = jest.fn<
  Promise<SaveActivationResult>,
  [SaveActivationInput, (() => void)?]
>();
// P-08 (HU-14): un servicio en memoria que se rehace en cada prueba.
let abcde: FakeAbcde = createFakeAbcde();
const mockRequestSync = jest.fn<'started', [string]>(() => 'started');
const mockChannel = createOutboxStatusChannel();

// Contacto con el Hospital Padrino (HU-13): estas pruebas no leen avisos de contacto, así que el panel de
// P-05 y P-07 no tiene nada que mostrar; sus pruebas propias están en `contact-panel.test.tsx`.
const mockContactServices = {
  loadContactPrompt: async () => ({
    ok: true as const,
    prompt: {
      reason: 'HPP_CONFIRMATION' as const,
      notices: [],
      contacts: [],
      settled: false,
      open: true,
    },
  }),
  registerContact: async () => ({ ok: true as const, saved: true as const, contacts: [] }),
};

jest.mock('../../src/features/atencion/infrastructure/attention-services', () => ({
  getAttentionServices: () => ({
    start: (input: StartInput, afterSave?: () => void) => mockStart(input, afterSave),
    loadHeaderFacts: (id: string) => mockLoad(id),
    loadPatientData: (id: string) => mockLoadPatient(id),
    savePatientData: (input: SavePatientDataInput, afterSave?: () => void) =>
      mockSavePatient(input, afterSave),
    loadDiagnosis: (id: string, userId: string) => mockLoadDiagnosis(id, userId),
    // Cronómetro y avisos de hitos (HU-12): sin avisos y sin notificaciones del sistema.
    milestones: {
      start: async () => ({ notifications: 'granted', showNotificationsNotice: false }),
      check: async () => ({
        alert: null,
        preferences: { sound: true, vibration: true },
        clockChange: null,
      }),
      stop: async () => undefined,
      preferences: async () => ({ sound: true, vibration: true }),
      savePreferences: async () => undefined,
      catalog: () => [],
    },
  }),
  getEvaluationServices: () => ({
    previewShockIndex: (heartRate: number | null, systolic: number | null) =>
      heartRate !== null && systolic !== null && systolic > 0 ? heartRate / systolic : null,
    showEvaluation: () => ({ ok: true, notices: [] }),
    reviewEvaluation: (input: EvaluationInput) => mockReview(input),
    confirmEvaluation: (input: EvaluationInput, afterSave?: () => void) =>
      mockConfirmEvaluation(input, afterSave),
    loadDiagnosis: (id: string, userId: string) => mockLoadDiagnosis(id, userId),
    loadSeverity: (id: string, userId: string) => mockLoadSeverity(id, userId),
    loadHistory: (id: string, userId: string) => mockLoadHistory(id, userId),
    closeAttention: (input: CloseInput, afterSave?: () => void) => mockClose(input, afterSave),
    ...mockContactServices,
  }),
  getAbcdeServices: () => ({
    loadAbcde: (id: string, userId: string) => abcde.api.loadAbcde(id, userId),
    markTreatment: (input: MarkTreatmentInput, afterSave?: () => void) =>
      abcde.api.markTreatment(input, afterSave),
    voidTreatment: (input: VoidTreatmentInput, afterSave?: () => void) =>
      abcde.api.voidTreatment(input, afterSave),
  }),
  getManagementServices: () => ({
    loadActivation: (id: string, userId: string) => mockLoadActivation(id, userId),
    saveActivation: (input: SaveActivationInput, afterSave?: () => void) =>
      mockSaveActivation(input, afterSave),
    ...mockContactServices,
  }),
}));

jest.mock('../../src/features/offline/infrastructure/offline-services', () => ({
  getOfflineServices: () => ({
    currentStatus: mockChannel.current,
    subscribeStatus: mockChannel.subscribe,
    refreshStatus: async () => mockChannel.current(),
    syncStateOf: async () => 'pending',
    retryFailed: async () => 0,
  }),
}));

jest.mock('../../src/features/authentication/infrastructure/auth-services', () => ({
  getAuthServices: () => ({ requestSync: (reason: string) => mockRequestSync(reason) }),
}));

// El mock de React Native da `fontScale: 2`, que activa el modo compacto de la cabecera; estas pruebas
// miran la cabecera completa, con texto normal.
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 360, height: 800, scale: 2, fontScale: 1 }),
}));

jest.setTimeout(30_000);

const ID = HEADER_ATTENTION_ID;
const facts = (level: 'LOW' | 'MEDIUM_HIGH', closed = false): HeaderFacts => ({
  attention: closed ? closedAttention() : openAttention(),
  events: [startEvent(level)],
  measurements: [],
  stage: null,
  confirmed: false,
  massive: false,
  confirmedAt: null,
  milestones: [],
});

// La misma atención con una evaluación confirmada (600 mL, 100/60, FC 110, IC 1,10).
const withEvaluation = (): HeaderFacts => ({
  ...facts('LOW'),
  measurements: [{ event: measurementFor({ draft: completeDraft() }), ic: 1.1 }],
});

const Home = (): ReactElement => <Text>Inicio de prueba</Text>;

const typeEvaluation = async (): Promise<void> => {
  await fireEvent.changeText(await screen.findByTestId('evaluation-bleeding-ml'), '600');
  await fireEvent.press(screen.getByTestId('evaluation-bleeding-time-LESS_THAN_2H'));
  await fireEvent.changeText(screen.getByTestId('evaluation-systolic'), '100');
  await fireEvent.changeText(screen.getByTestId('evaluation-diastolic'), '60');
  await fireEvent.changeText(screen.getByTestId('evaluation-heart-rate'), '110');
};

let patient: PatientDataView = filledPatientView();
// La activación de la atención (HU-11): el servicio de prueba la actualiza al guardar, como la base real.
let activation: ActivationView = activationViewOf();

const typeBirthDate = async (day: string, month: string, year: string): Promise<void> => {
  await fireEvent.changeText(await screen.findByTestId('birth-day'), day);
  await fireEvent.changeText(screen.getByTestId('birth-month'), month);
  await fireEvent.changeText(screen.getByTestId('birth-year'), year);
};

const routes = {
  'dashboard/index': Home,
  'atencion/_layout': AttentionStackLayout,
  'atencion/nueva': NewAttentionRoute,
  'atencion/[id]/_layout': AttentionLayout,
  'atencion/[id]/index': AttentionSummaryRoute,
  'atencion/[id]/paciente': PatientDataRoute,
  'atencion/[id]/evaluacion': EvaluationRoute,
  'atencion/[id]/evaluacion/resumen': EvaluationSummaryRoute,
  'atencion/[id]/resultado': DiagnosisRoute,
  'atencion/[id]/severidad': SeverityRoute,
  'atencion/[id]/ayuda': AidRoute,
  'atencion/[id]/manejo': ManagementRoute,
  'atencion/[id]/abcde': AbcdeRoute,
  'atencion/[id]/control': ControlRoute,
  'atencion/[id]/historial': HistoryRoute,
};

beforeEach(() => {
  abcde = createFakeAbcde();
  mockStart.mockReset();
  mockStart.mockImplementation(async (_input, afterSave) => {
    afterSave?.();
    return { ok: true, attentionId: ID, code: 'HPP-A000-0001' };
  });
  mockLoad.mockReset();
  mockLoad.mockResolvedValue(facts('LOW'));
  // La paciente de la atención: la captura de P-02 la completa, como hace la base real.
  patient = filledPatientView();
  mockLoadPatient.mockReset();
  mockLoadPatient.mockImplementation(async () => patient);
  mockSavePatient.mockReset();
  mockSavePatient.mockImplementation(async (input, afterSave) => {
    patient = filledPatientView({
      data: { birthDate: input.data.birthDate, weightTenthsKg: input.data.weightTenthsKg },
    });
    afterSave?.();
    return { ok: true, changed: true };
  });
  activation = activationViewOf();
  mockLoadActivation.mockReset();
  mockLoadActivation.mockImplementation(async () => ({ ok: true, view: activation }));
  mockSaveActivation.mockReset();
  mockSaveActivation.mockImplementation(async (input, afterSave) => {
    const leader = input.leader.trim() === '' ? null : input.leader.trim();
    const changed =
      leader !== activation.activation.leader ||
      (input.markDone && !activation.activation.teamDefined);
    const doneAt = input.markDone && activation.doneAt === null ? DONE_AT : activation.doneAt;
    activation = {
      ...activation,
      activation: { teamDefined: activation.activation.teamDefined || input.markDone, leader },
      doneAt,
    };
    if (changed) {
      afterSave?.();
    }
    return { ok: true, changed, activation: activation.activation, doneAt };
  });
  mockLoadDiagnosis.mockReset();
  mockLoadDiagnosis.mockResolvedValue(viewOf(null));
  mockLoadSeverity.mockReset();
  mockLoadSeverity.mockResolvedValue(severityViewOf(null));
  mockLoadHistory.mockReset();
  mockLoadHistory.mockResolvedValue(historyViewOf());
  mockClose.mockReset();
  // Como el servicio de verdad: tras guardar, avisa para pedir la sincronización.
  mockClose.mockImplementation(async (_input, afterSave) => {
    afterSave?.();
    return { ok: true };
  });
  mockReview.mockReset();
  mockReview.mockResolvedValue({ ok: true, shockIndex: 1.1 });
  mockConfirmEvaluation.mockReset();
  mockConfirmEvaluation.mockImplementation(async (_input, afterSave) => {
    // Como la base real: la evaluación confirmada queda en la atención y el resumen la lee, y el
    // resultado se calcula con ella (160/110, FC 80: «No cumple»).
    mockLoad.mockResolvedValue(withEvaluation());
    mockLoadDiagnosis.mockResolvedValue(viewOf(notMetDiagnosis()));
    afterSave?.();
    return {
      ok: true,
      measurementId: 'm-1',
      next: 'P05',
      notices: [],
      derived: {
        shockIndex: 1.1,
        diagnosticPositive: false,
        calculatedStage: null,
        massive: false,
        stageBefore: null,
        stageAfter: null,
        firstConfirmation: false,
      },
    };
  });
  useEvaluationDraftStore.getState().clear();
  mockRequestSync.mockClear();
  mockChannel.publish({ pending: 0, sending: 0, failed: 0, conflict: 0, isSyncing: false });
  useAttentionStore.setState({
    currentAttentionId: null,
    listVersion: 0,
    reevaluation: null,
    notice: null,
  });
  useAuthStore.setState({ status: 'authenticated', syncStatus: 'sync-ok', user: USER });
});

describe('route /atencion/nueva (P-01)', () => {
  it('opens with the level as the first data and nothing preselected', async () => {
    await renderRouter(routes, { initialUrl: '/atencion/nueva' });
    expect(await screen.findByTestId('new-attention-screen')).toBeTruthy();
    expect(screen.getByTestId('level-low').props.accessibilityState).toMatchObject({
      checked: false,
    });
    expect(screen.getByTestId('level-medium-high').props.accessibilityState).toMatchObject({
      checked: false,
    });
    expect(screen).toHavePathname('/atencion/nueva');
  });

  it('stays on P-01 with MSG-01 when no level was chosen, and creates nothing (CA-01.2)', async () => {
    await renderRouter(routes, { initialUrl: '/atencion/nueva' });
    await fireEvent.press(await screen.findByTestId('new-attention-submit'));
    expect(
      within(screen.getByTestId('level-error')).getByText(
        'Seleccione el nivel de complejidad del hospital para continuar.',
      ),
    ).toBeTruthy();
    expect(mockStart).not.toHaveBeenCalled();
    expect(screen).toHavePathname('/atencion/nueva');
  });

  it('starts the attention with the chosen level and the user of the session', async () => {
    await renderRouter(routes, { initialUrl: '/atencion/nueva' });
    await fireEvent.press(await screen.findByTestId('level-medium-high'));
    await fireEvent.press(screen.getByTestId('new-attention-submit'));
    await waitFor(() => expect(mockStart).toHaveBeenCalledTimes(1));
    expect(mockStart.mock.calls[0]?.[0]).toEqual({ level: 'MEDIUM_HIGH', userId: USER.id });
  });

  it('asks for the sync pass after saving, without waiting for the network (CA-01.7)', async () => {
    await renderRouter(routes, { initialUrl: '/atencion/nueva' });
    await fireEvent.press(await screen.findByTestId('level-low'));
    await fireEvent.press(screen.getByTestId('new-attention-submit'));
    await waitFor(() => expect(mockRequestSync).toHaveBeenCalledWith('after-save'));
    expect(mockRequestSync).toHaveBeenCalledTimes(1);
  });

  it('replaces the route with P-02, so «atrás» does not come back to P-01', async () => {
    patient = emptyPatientView();
    await renderRouter(routes, { initialUrl: '/atencion/nueva' });
    await fireEvent.press(await screen.findByTestId('level-low'));
    await fireEvent.press(screen.getByTestId('new-attention-submit'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/paciente`));
    expect(screen.queryByTestId('new-attention-screen')).toBeNull();
    expect(await screen.findByTestId('patient-data-screen')).toBeTruthy();
  });

  it('goes back to the home screen with «Volver» when there is nothing to go back to', async () => {
    await renderRouter(routes, { initialUrl: '/atencion/nueva' });
    await fireEvent.press(await screen.findByTestId('new-attention-cancel'));
    await waitFor(() => expect(screen).toHavePathname('/dashboard'));
    expect(mockStart).not.toHaveBeenCalled();
  });
});

describe('route /atencion/{id} (provisional summary under the persistent header)', () => {
  it('shows the header with the level and the code above the summary (CA-01.5, CA-01.6)', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}` });
    expect(await screen.findByTestId('header-level')).toHaveTextContent(
      'Hospital de baja complejidad',
      { exact: false },
    );
    expect(screen.getByTestId('header-code')).toHaveTextContent('HPP-A000-0001', { exact: false });
    expect(await screen.findByTestId('attention-summary-screen')).toBeTruthy();
  });

  it('shows only the lane of low complexity (CA-01.3)', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}` });
    await screen.findByTestId('lane-action-severity-aids');
    expect(screen.queryByTestId('lane-action-arterial-gases')).toBeNull();
    expect(screen.queryByTestId('lane-action-tamponade-test')).toBeNull();
    expect(screen.queryByTestId('lane-action-surgical-control')).toBeNull();
    expect(screen.queryByTestId('lane-action-massive-transfusion-package')).toBeNull();
  });

  it('adds the arterial gases for medium or high complexity (CA-01.4)', async () => {
    mockLoad.mockResolvedValue(facts('MEDIUM_HIGH'));
    await renderRouter(routes, { initialUrl: `/atencion/${ID}` });
    expect(await screen.findByTestId('lane-action-arterial-gases')).toBeTruthy();
    expect(screen.getByText('Gases arteriales')).toBeTruthy();
  });

  it('has no control to change the level on the screen of an attention (CA-01.6)', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}` });
    await screen.findByTestId('attention-summary-screen');
    expect(screen.queryByTestId('level-selector')).toBeNull();
    expect(screen.queryByTestId('level-low')).toBeNull();
  });

  it('goes back to the home screen', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}` });
    await fireEvent.press(await screen.findByTestId('attention-summary-back'));
    await waitFor(() => expect(screen).toHavePathname('/dashboard'));
  });

  it('shows the pending state in the header when the attention was saved offline (CA-01.7)', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}` });
    expect(await screen.findByTestId('sync-state-badge-pending')).toBeTruthy();
  });
});

describe('route /atencion/{id}/paciente (P-02 under the persistent header)', () => {
  it('keeps the header with the level and the code above the screen', async () => {
    patient = emptyPatientView();
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/paciente` });
    expect(await screen.findByTestId('patient-data-screen')).toBeTruthy();
    expect(screen.getByTestId('header-level')).toHaveTextContent('Hospital de baja complejidad', {
      exact: false,
    });
    expect(screen.getByTestId('header-code')).toHaveTextContent('HPP-A000-0001', { exact: false });
  });

  it('saves the data with the user of the session and goes on to the evaluation (D3-19)', async () => {
    patient = emptyPatientView();
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/paciente` });
    await typeBirthDate('15', '03', '1995');
    await fireEvent.changeText(screen.getByTestId('patient-weight'), '65,5');
    await fireEvent.press(screen.getByTestId('patient-data-submit'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/evaluacion`));
    expect(mockSavePatient).toHaveBeenCalledTimes(1);
    expect(mockSavePatient.mock.calls[0]?.[0]).toEqual({
      attentionId: ID,
      data: { birthDate: '1995-03-15', weightTenthsKg: 655 },
      userId: USER.id,
    });
    expect(await screen.findByTestId('evaluation-screen')).toBeTruthy();
    expect(screen.queryByTestId('patient-data-screen')).toBeNull();
  });

  it('asks for the sync pass after saving (CA-02.8)', async () => {
    patient = emptyPatientView();
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/paciente` });
    await typeBirthDate('15', '03', '1995');
    await fireEvent.press(screen.getByTestId('patient-data-submit'));
    await waitFor(() => expect(mockRequestSync).toHaveBeenCalledWith('after-save'));
  });

  it('stays on P-02 with MSG-02 when the date is missing, and saves nothing (CA-02.1)', async () => {
    patient = emptyPatientView();
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/paciente` });
    await fireEvent.press(await screen.findByTestId('patient-data-submit'));
    expect(
      within(screen.getByTestId('birth-date-error')).getByText(
        'Complete los campos obligatorios: Fecha de nacimiento.',
      ),
    ).toBeTruthy();
    expect(mockSavePatient).not.toHaveBeenCalled();
    expect(screen).toHavePathname(`/atencion/${ID}/paciente`);
  });

  it('goes to the home screen with «Volver» on the first capture', async () => {
    patient = emptyPatientView();
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/paciente` });
    await fireEvent.press(await screen.findByTestId('patient-data-cancel'));
    await waitFor(() => expect(screen).toHavePathname('/dashboard'));
    expect(mockSavePatient).not.toHaveBeenCalled();
  });
});

describe('summary and P-02 together (CA-02.6, CA-02.7, R-NAV-01)', () => {
  it('shows the data of the patient on the summary', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}` });
    expect(await screen.findByTestId('summary-birth-date')).toHaveTextContent('15/03/1995', {
      exact: false,
    });
    expect(screen.getByTestId('summary-age')).toHaveTextContent('Edad: 31 años', { exact: false });
  });

  it('takes an attention without a date of birth from the summary to P-02 first (R-NAV-01)', async () => {
    patient = emptyPatientView();
    await renderRouter(routes, { initialUrl: `/atencion/${ID}` });
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/paciente`));
    expect(await screen.findByTestId('patient-data-screen')).toBeTruthy();
  });

  it('edits the data from the summary and comes back to it with the new values (CA-02.6)', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}` });
    await fireEvent.press(await screen.findByTestId('attention-summary-edit-patient'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/paciente`));
    expect(screen).toHaveSearchParams({ id: ID, modo: 'editar' });
    expect(await screen.findByText('Guardar')).toBeTruthy();
    expect(screen.getByTestId('birth-year').props.value).toBe('1995');
    await fireEvent.changeText(screen.getByTestId('patient-weight'), '70,2');
    await fireEvent.press(screen.getByTestId('patient-data-submit'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}`));
    await waitFor(() =>
      expect(screen.getByTestId('summary-weight')).toHaveTextContent('Peso: 70,2 kg', {
        exact: false,
      }),
    );
  });

  it('comes back to the summary with «Volver» when editing, without saving', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}` });
    await fireEvent.press(await screen.findByTestId('attention-summary-edit-patient'));
    await fireEvent.press(await screen.findByTestId('patient-data-cancel'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}`));
    expect(mockSavePatient).not.toHaveBeenCalled();
  });

  it('has no edit button on the summary of a closed attention', async () => {
    mockLoad.mockResolvedValue(facts('LOW', true));
    patient = filledPatientView({ editable: false });
    await renderRouter(routes, { initialUrl: `/atencion/${ID}` });
    await screen.findByTestId('summary-birth-date');
    expect(screen.queryByTestId('attention-summary-edit-patient')).toBeNull();
  });
});

describe('route /atencion/{id}/evaluacion (P-03 and P-04 under the persistent header, D3-19)', () => {
  it('keeps the header with the level and the code above P-03', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/evaluacion` });
    expect(await screen.findByTestId('evaluation-screen')).toBeTruthy();
    expect(screen.getByTestId('header-level')).toHaveTextContent('Hospital de baja complejidad', {
      exact: false,
    });
    expect(screen.getByTestId('header-code')).toHaveTextContent('HPP-A000-0001', { exact: false });
  });

  it('offers the evaluation from the summary while there is none', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}` });
    expect(await screen.findByTestId('summary-evaluation-pending')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('attention-summary-start-evaluation'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/evaluacion`));
    expect(await screen.findByTestId('evaluation-screen')).toBeTruthy();
  });

  it('reviews on P-03, shows P-04 and gives the draft back with «Corregir datos» (CA-03.9)', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/evaluacion` });
    await typeEvaluation();
    await fireEvent.press(screen.getByTestId('evaluation-review'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/evaluacion/resumen`));
    expect(mockReview).toHaveBeenCalledTimes(1);
    expect(mockReview.mock.calls[0]?.[0]).toMatchObject({ attentionId: ID, userId: USER.id });
    expect(await screen.findByTestId('evaluation-summary-screen')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('evaluation-summary-correct'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/evaluacion`));
    expect(screen.getByTestId('evaluation-bleeding-ml').props.value).toBe('600');
    expect(screen.getByTestId('evaluation-heart-rate').props.value).toBe('110');
    expect(mockConfirmEvaluation).not.toHaveBeenCalled();
  });

  it('stays on P-03 when the review does not pass', async () => {
    mockReview.mockResolvedValue({
      ok: false,
      kind: 'invalid',
      issues: {
        missing: ['heartRate'],
        crossError: false,
        typeErrors: [],
        ceilings: [],
        rangeWarnings: [],
        messages: ['Complete los campos obligatorios: FC.'],
      },
    });
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/evaluacion` });
    await fireEvent.press(await screen.findByTestId('evaluation-review'));
    expect(await screen.findByText('Complete los campos obligatorios: FC.')).toBeTruthy();
    expect(screen).toHavePathname(`/atencion/${ID}/evaluacion`);
  });

  it('confirms on P-04, asks for the sync pass and lands on P-05 over the summary (D4-12)', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/evaluacion` });
    await typeEvaluation();
    await fireEvent.press(screen.getByTestId('evaluation-review'));
    await fireEvent.press(await screen.findByTestId('evaluation-summary-confirm'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/resultado`));
    expect(mockConfirmEvaluation).toHaveBeenCalledTimes(1);
    expect(mockConfirmEvaluation.mock.calls[0]?.[0]).toMatchObject({
      attentionId: ID,
      userId: USER.id,
    });
    await waitFor(() => expect(mockRequestSync).toHaveBeenCalledWith('after-save'));
    expect(await screen.findByTestId('diagnosis-screen')).toBeTruthy();
    expect(useEvaluationDraftStore.getState().attentionId).toBeNull();
    // «Atrás» en P-05 lleva al resumen, que ya muestra la evaluación guardada.
    await act(async () => {
      router.back();
    });
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}`));
    expect(await screen.findByTestId('summary-evaluation-bleeding')).toHaveTextContent(
      'Sangrado: 600 mL',
      { exact: false },
    );
    expect(screen.getByTestId('summary-evaluation-pressure')).toHaveTextContent(
      'Presión arterial: 100/60 mmHg',
      { exact: false },
    );
    expect(screen.getByTestId('summary-evaluation-ic')).toHaveTextContent(
      'Índice de choque: 1,10',
      { exact: false },
    );
  });

  it('lands on the summary when the rules decide any other screen than P-05 or P-07', async () => {
    mockConfirmEvaluation.mockImplementation(async (_input, afterSave) => {
      mockLoad.mockResolvedValue(withEvaluation());
      afterSave?.();
      return {
        ok: true,
        measurementId: 'm-1',
        next: 'P-04',
        notices: [],
        derived: {
          shockIndex: 1.1,
          diagnosticPositive: true,
          calculatedStage: 2,
          massive: false,
          stageBefore: 1,
          stageAfter: 1,
          firstConfirmation: false,
        },
      };
    });
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/evaluacion` });
    await typeEvaluation();
    await fireEvent.press(screen.getByTestId('evaluation-review'));
    await fireEvent.press(await screen.findByTestId('evaluation-summary-confirm'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}`));
    expect(screen.queryByTestId('diagnosis-screen')).toBeNull();
  });

  it('does not offer a second first evaluation once one is registered (D-CG-26)', async () => {
    mockLoad.mockResolvedValue(withEvaluation());
    await renderRouter(routes, { initialUrl: `/atencion/${ID}` });
    await screen.findByTestId('summary-evaluation-bleeding');
    expect(screen.queryByTestId('attention-summary-start-evaluation')).toBeNull();
    expect(screen.queryByTestId('summary-evaluation-pending')).toBeNull();
  });

  it('does not come back to P-04 or P-03 with «atrás» after confirming', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/evaluacion` });
    await typeEvaluation();
    await fireEvent.press(screen.getByTestId('evaluation-review'));
    await fireEvent.press(await screen.findByTestId('evaluation-summary-confirm'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/resultado`));
    expect(screen.queryByTestId('evaluation-summary-screen')).toBeNull();
    expect(screen.queryByTestId('evaluation-screen')).toBeNull();
    await act(async () => {
      router.back();
    });
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}`));
    expect(screen.queryByTestId('evaluation-summary-screen')).toBeNull();
    expect(screen.queryByTestId('evaluation-screen')).toBeNull();
  });

  it('throws the draft away with «Volver» and leaves to the summary', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/evaluacion` });
    await typeEvaluation();
    await fireEvent.press(screen.getByTestId('evaluation-cancel'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}`));
    expect(useEvaluationDraftStore.getState().attentionId).toBeNull();
    expect(mockReview).not.toHaveBeenCalled();
  });

  it('opens P-04 without a draft and says so', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/evaluacion/resumen` });
    expect(await screen.findByTestId('evaluation-summary-empty')).toBeTruthy();
    expect(screen.queryByTestId('evaluation-summary-confirm')).toBeNull();
  });
});

describe('route /atencion/{id}/resultado (P-05 under the persistent header, HU-04)', () => {
  it('keeps the header above P-05 and shows the result of the engine', async () => {
    mockLoad.mockResolvedValue(withEvaluation());
    mockLoadDiagnosis.mockResolvedValue(viewOf(confirmedDiagnosis()));
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/resultado` });
    expect(await screen.findByTestId('diagnosis-title')).toHaveTextContent(
      'Hemorragia confirmada',
      { exact: false },
    );
    expect(screen.getByTestId('header-level')).toHaveTextContent('Hospital de baja complejidad', {
      exact: false,
    });
    expect(mockLoadDiagnosis).toHaveBeenCalledWith(ID, USER.id);
  });

  it('opens it from the summary with «Ver resultado»', async () => {
    mockLoad.mockResolvedValue(withEvaluation());
    mockLoadDiagnosis.mockResolvedValue(viewOf(notMetDiagnosis()));
    await renderRouter(routes, { initialUrl: `/atencion/${ID}` });
    expect(await screen.findByTestId('summary-diagnosis')).toHaveTextContent(
      'No cumple con la definición',
      { exact: false },
    );
    await fireEvent.press(screen.getByTestId('attention-summary-view-diagnosis'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/resultado`));
    expect(await screen.findByTestId('diagnosis-screen')).toBeTruthy();
  });

  it('opens the severity with «Ver severidad» and comes back to P-05', async () => {
    mockLoad.mockResolvedValue(withEvaluation());
    mockLoadDiagnosis.mockResolvedValue(viewOf(confirmedDiagnosis()));
    mockLoadSeverity.mockResolvedValue(severityViewOf(stageTwoSeverity()));
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/resultado` });
    await fireEvent.press(await screen.findByTestId('diagnosis-view-severity'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/severidad`));
    expect(await screen.findByTestId('severity-stage')).toHaveTextContent('Estadio II', {
      exact: false,
    });
    await fireEvent.press(screen.getByTestId('severity-back'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/resultado`));
    expect(await screen.findByTestId('diagnosis-screen')).toBeTruthy();
  });

  it('opens a new evaluation with an empty draft with «Reevaluar»', async () => {
    mockLoad.mockResolvedValue(withEvaluation());
    mockLoadDiagnosis.mockResolvedValue(viewOf(notMetDiagnosis()));
    useEvaluationDraftStore.getState().begin(ID);
    useEvaluationDraftStore
      .getState()
      .update((form) => ({ ...form, texts: { ...form.texts, bleedingMl: '900' } }));
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/resultado` });
    await fireEvent.press(await screen.findByTestId('diagnosis-reevaluate'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/evaluacion`));
    expect((await screen.findByTestId('evaluation-bleeding-ml')).props.value).toBe('');
  });

  it('closes the attention after the confirmation and leaves to the home (MSG-31)', async () => {
    mockLoad.mockResolvedValue(withEvaluation());
    mockLoadDiagnosis.mockResolvedValue(viewOf(notMetDiagnosis()));
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/resultado` });
    await fireEvent.press(await screen.findByTestId('diagnosis-close'));
    await fireEvent.press(await screen.findByTestId('diagnosis-close-confirm'));
    await waitFor(() => expect(screen).toHavePathname('/dashboard'));
    expect(mockClose).toHaveBeenCalledTimes(1);
    expect(mockClose.mock.calls[0]?.[0]).toEqual({ attentionId: ID, userId: USER.id });
    await waitFor(() => expect(mockRequestSync).toHaveBeenCalledWith('after-save'));
    expect(useAttentionStore.getState().listVersion).toBeGreaterThan(0);
  });

  it('goes back to the summary of the attention with «Volver al resumen»', async () => {
    mockLoad.mockResolvedValue(withEvaluation());
    mockLoadDiagnosis.mockResolvedValue(viewOf(confirmedDiagnosis()));
    await renderRouter(routes, { initialUrl: `/atencion/${ID}` });
    await fireEvent.press(await screen.findByTestId('attention-summary-view-diagnosis'));
    await fireEvent.press(await screen.findByTestId('diagnosis-back'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}`));
    expect(await screen.findByTestId('attention-summary-screen')).toBeTruthy();
  });

  it('opens the summary when P-05 was opened alone and «Volver al resumen» has nothing below', async () => {
    mockLoad.mockResolvedValue(withEvaluation());
    mockLoadDiagnosis.mockResolvedValue(viewOf(confirmedDiagnosis()));
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/resultado` });
    await fireEvent.press(await screen.findByTestId('diagnosis-back'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}`));
  });

  it('keeps the attention open and on P-05 with «Cancelar»', async () => {
    mockLoad.mockResolvedValue(withEvaluation());
    mockLoadDiagnosis.mockResolvedValue(viewOf(notMetDiagnosis()));
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/resultado` });
    await fireEvent.press(await screen.findByTestId('diagnosis-close'));
    await fireEvent.press(await screen.findByTestId('diagnosis-close-cancel'));
    expect(mockClose).not.toHaveBeenCalled();
    expect(screen).toHavePathname(`/atencion/${ID}/resultado`);
  });

  it('shows the summary of a closed attention as read-only, with the result and no actions', async () => {
    mockLoad.mockResolvedValue({ ...withEvaluation(), attention: closedAttention() });
    mockLoadPatient.mockResolvedValue(filledPatientView({ editable: false }));
    mockLoadDiagnosis.mockResolvedValue(viewOf(notMetDiagnosis(), false));
    await renderRouter(routes, { initialUrl: `/atencion/${ID}` });
    expect(await screen.findByTestId('summary-closed')).toHaveTextContent(
      'Atención cerrada: No cumple con la definición',
      { exact: false },
    );
    expect(screen.queryByTestId('attention-summary-start-evaluation')).toBeNull();
    expect(screen.queryByTestId('attention-summary-edit-patient')).toBeNull();
  });
});

describe('route /atencion/{id}/severidad (P-06 under the persistent header, HU-07)', () => {
  beforeEach(() => {
    mockLoad.mockResolvedValue({ ...withEvaluation(), stage: 2 });
    mockLoadDiagnosis.mockResolvedValue(viewOf(confirmedDiagnosis()));
    mockLoadSeverity.mockResolvedValue(severityViewOf(stageTwoSeverity()));
  });

  it('keeps the header above P-06 and shows the stage of the engine for the user', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/severidad` });
    expect(await screen.findByTestId('severity-stage')).toHaveTextContent('Estadio II', {
      exact: false,
    });
    expect(screen.getByTestId('severity-message')).toHaveTextContent(
      'Estadio II. Inicie manejo inmediato.',
      { exact: false },
    );
    expect(screen.getByTestId('header-level')).toHaveTextContent('Hospital de baja complejidad', {
      exact: false,
    });
    expect(mockLoadSeverity).toHaveBeenCalledWith(ID, USER.id);
  });

  it('shows the stage calculated by the rules in the persistent header (D7-13)', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/severidad` });
    expect(await screen.findByTestId('header-stage')).toHaveTextContent('Estadio II', {
      exact: false,
    });
  });

  it('shows no stage in the header while the rules give none', async () => {
    mockLoad.mockResolvedValue(withEvaluation());
    mockLoadSeverity.mockResolvedValue(severityViewOf(null));
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/severidad` });
    expect(await screen.findByTestId('severity-undetermined')).toBeTruthy();
    expect(screen.queryByTestId('header-stage')).toBeNull();
  });

  it('opens P-07 with «Iniciar manejo inmediato» under the same header and comes back (HU-11)', async () => {
    mockLoadSeverity.mockResolvedValue(severityViewOf(stageThreeSeverity()));
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/severidad` });
    await fireEvent.press(await screen.findByTestId('severity-start-management'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/manejo`));
    expect(await screen.findByTestId('management-first-action')).toHaveTextContent(
      'Defina el Líder y establezca las posiciones',
    );
    expect(screen.getByTestId('header-level')).toBeTruthy();
    expect(mockLoadActivation).toHaveBeenCalledWith(ID, USER.id);
    await fireEvent.press(screen.getByTestId('management-back'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/severidad`));
    expect(await screen.findByTestId('severity-stage')).toHaveTextContent('Estadio III', {
      exact: false,
    });
  });

  it('saves the leader with «Hecho», shows the time and asks for a sync pass (HU-11, CA-11.3, CA-11.7)', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/manejo` });
    await fireEvent.changeText(await screen.findByTestId('management-leader'), '  Dra. Perez ');
    await fireEvent.press(screen.getByTestId('management-done'));
    expect(await screen.findByTestId('management-done-at')).toHaveTextContent(
      `Hecho a las ${DONE_CLOCK}`,
    );
    expect(mockSaveActivation).toHaveBeenCalledWith(
      { attentionId: ID, userId: USER.id, leader: '  Dra. Perez ', markDone: true },
      expect.any(Function),
    );
    await waitFor(() => expect(mockRequestSync).toHaveBeenCalledWith('after-save'));
  });

  it('opens the ABCDE with «Iniciar ABCDE» without «Hecho» or a leader, under the same header, and comes back (HU-11, HU-14)', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/manejo` });
    await fireEvent.press(await screen.findByTestId('management-start-abcde'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/abcde`));
    expect(await screen.findByTestId('abcde-step-A')).toBeTruthy();
    expect(screen.getByTestId('header-level')).toBeTruthy();
    expect(mockSaveActivation).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('abcde-back'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/manejo`));
    expect(await screen.findByTestId('management-first-action')).toBeTruthy();
  });

  it('marks a step in the ABCDE, shows its hour and asks for a sync pass (HU-14, CA-14.2)', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/abcde` });
    await fireEvent.press(await screen.findByTestId('abcde-mark-AIRWAY'));
    expect(await screen.findByTestId('abcde-marked-AIRWAY-0')).toHaveTextContent(
      /^Hecho a las \d\d:\d\d$/,
    );
    expect(abcde.marked).toEqual([{ item: 'AIRWAY', route: null }]);
    await waitFor(() => expect(mockRequestSync).toHaveBeenCalledWith('after-save'));
  });

  it('continues from the ABCDE with nothing marked and comes back (HU-14, CA-14.8)', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/abcde` });
    await fireEvent.press(await screen.findByTestId('abcde-continue'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/control`));
    expect(await screen.findByTestId('control-pending-text')).toHaveTextContent(
      'El control del sangrado y la remisión llegan con la historia HU-18.',
    );
    expect(abcde.marked).toEqual([]);
    await fireEvent.press(screen.getByTestId('control-pending-back'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/abcde`));
    expect(await screen.findByTestId('abcde-step-A')).toBeTruthy();
  });

  it('opens an aid on top of P-06 and comes back to P-06 with «Volver» (HU-08, CA-08.3)', async () => {
    mockLoadSeverity.mockResolvedValue(severityViewOf(stageTwoSeverity(), true, 'MEDIUM_HIGH'));
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/severidad` });
    await fireEvent.press(await screen.findByTestId('severity-aid-base-deficit'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/ayuda`));
    expect(await screen.findByText('Gases arteriales')).toBeTruthy();
    expect(screen.getByTestId('header-level')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('aid-back'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/severidad`));
    expect(await screen.findByTestId('severity-stage')).toBeTruthy();
  });

  it('opens P-06 instead of an aid that does not exist', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/ayuda?tipo=inexistente` });
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/severidad`));
  });

  it('goes to the result when it was opened alone, with «Volver al resultado»', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/severidad` });
    await fireEvent.press(await screen.findByTestId('severity-back'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/resultado`));
  });
});

const MSG_12 = {
  id: 'MSG-12',
  text: 'La nueva medición corresponde a Estadio I; la atención se mantiene en Estadio II.',
} as const;
const MSG_11 = { id: 'MSG-11', text: 'Estadio III. Inicie manejo inmediato.' } as const;

// Lo que da el servicio al guardar una reevaluación: la pantalla a la que vuelve y el aviso del motor.
const reevaluationResult = (
  next: string,
  notices: ConfirmResult extends infer R ? (R extends { notices: infer N } ? N : never) : never,
  stages: { readonly before: number; readonly after: number },
): ConfirmResult => ({
  ok: true,
  measurementId: 'm-2',
  next,
  notices,
  derived: {
    shockIndex: 1.1,
    diagnosticPositive: true,
    calculatedStage: stages.after,
    massive: false,
    stageBefore: stages.before,
    stageAfter: stages.after,
    firstConfirmation: false,
  },
});

const answerWith = (result: ConfirmResult): void => {
  mockConfirmEvaluation.mockImplementation(async (_input, afterSave) => {
    afterSave?.();
    return result;
  });
};

// Una HPP ya confirmada en estadio II: la cabecera ofrece «Reevaluar» y «Historial».
const confirmedAtStageTwo = (): void => {
  mockLoad.mockResolvedValue({ ...withEvaluation(), confirmed: true, stage: 2 });
  mockLoadDiagnosis.mockResolvedValue(viewOf(confirmedDiagnosis()));
  mockLoadSeverity.mockResolvedValue(severityViewOf(stageTwoSeverity()));
};

const confirmTypedEvaluation = async (): Promise<void> => {
  await typeEvaluation();
  await fireEvent.press(screen.getByTestId('evaluation-review'));
  await fireEvent.press(await screen.findByTestId('evaluation-summary-confirm'));
};

describe('reevaluation from P-05 (HU-06, CA-06.4, CA-06.5)', () => {
  beforeEach(confirmedAtStageTwo);

  it('goes back to P-05 after confirming, with the origin handed to the rules, and no notice', async () => {
    answerWith(reevaluationResult('P-05', [], { before: 2, after: 2 }));
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/resultado` });
    await fireEvent.press(await screen.findByTestId('diagnosis-reevaluate'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/evaluacion`));
    await confirmTypedEvaluation();
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/resultado`));
    expect(mockConfirmEvaluation.mock.calls[0]?.[0]).toMatchObject({ returnScreen: 'P-05' });
    expect(await screen.findByTestId('diagnosis-screen')).toBeTruthy();
    expect(screen.queryByTestId('attention-notice')).toBeNull();
    expect(useAttentionStore.getState().reevaluation).toBeNull();
  });

  it('throws the draft away with «Volver» on P-03 and comes back to P-05', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/resultado` });
    await fireEvent.press(await screen.findByTestId('diagnosis-reevaluate'));
    await typeEvaluation();
    await fireEvent.press(screen.getByTestId('evaluation-cancel'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/resultado`));
    expect(useEvaluationDraftStore.getState().attentionId).toBeNull();
    expect(useAttentionStore.getState().reevaluation).toBeNull();
    expect(mockConfirmEvaluation).not.toHaveBeenCalled();
  });
});

describe('reevaluation from the header of P-06 (HU-06, CA-06.2, CA-06.3, CA-06.10)', () => {
  beforeEach(confirmedAtStageTwo);

  const startFromSeverity = async (): Promise<void> => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/severidad` });
    await fireEvent.press(await screen.findByTestId('header-action-reevaluate'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/evaluacion`));
  };

  it('offers «Reevaluar», «Historial» and «Contactar Hospital Padrino» in the header (HU-13, CA-13.2)', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/severidad` });
    expect(await screen.findByTestId('header-action-reevaluate')).toBeTruthy();
    expect(screen.getByTestId('header-action-history')).toBeTruthy();
    expect(screen.getByTestId('header-action-contact-padrino')).toBeTruthy();
  });

  it('comes back to P-06 with the origin handed to the rules, and says MSG-12 under the header', async () => {
    answerWith(reevaluationResult('P-06', [MSG_12], { before: 2, after: 2 }));
    await startFromSeverity();
    await confirmTypedEvaluation();
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/severidad`));
    expect(mockConfirmEvaluation.mock.calls[0]?.[0]).toMatchObject({ returnScreen: 'P-06' });
    expect(await screen.findByTestId('attention-notice-text')).toHaveTextContent(MSG_12.text, {
      exact: false,
    });
    expect(screen.getByTestId('attention-notice-text').props.accessibilityRole).toBe('alert');
    expect(await screen.findByTestId('severity-stage')).toBeTruthy();
  });

  it('closes the notice with «Cerrar» and keeps the screen', async () => {
    answerWith(reevaluationResult('P-06', [MSG_12], { before: 2, after: 2 }));
    await startFromSeverity();
    await confirmTypedEvaluation();
    await fireEvent.press(await screen.findByTestId('attention-notice-close'));
    expect(screen.queryByTestId('attention-notice')).toBeNull();
    expect(screen).toHavePathname(`/atencion/${ID}/severidad`);
  });

  it('opens the management and says MSG-11 when the stage went up', async () => {
    answerWith(reevaluationResult('P-07', [MSG_11], { before: 2, after: 3 }));
    await startFromSeverity();
    await confirmTypedEvaluation();
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/manejo`));
    expect(await screen.findByTestId('attention-notice-text')).toHaveTextContent(MSG_11.text, {
      exact: false,
    });
    expect(useAttentionStore.getState().reevaluation).toBeNull();
  });

  it('does not say a notice when the rules give none', async () => {
    answerWith(reevaluationResult('P-06', [], { before: 2, after: 2 }));
    await startFromSeverity();
    await confirmTypedEvaluation();
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/severidad`));
    expect(screen.queryByTestId('attention-notice')).toBeNull();
  });

  it('throws the draft away with «Volver» on P-03 and comes back to P-06', async () => {
    await startFromSeverity();
    await typeEvaluation();
    await fireEvent.press(screen.getByTestId('evaluation-cancel'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/severidad`));
    expect(mockConfirmEvaluation).not.toHaveBeenCalled();
  });

  it('does not open a second evaluation on top of the one in progress', async () => {
    await startFromSeverity();
    await fireEvent.press(screen.getByTestId('header-action-reevaluate'));
    expect(screen).toHavePathname(`/atencion/${ID}/evaluacion`);
    expect(useAttentionStore.getState().reevaluation).toMatchObject({ screen: 'P-06' });
  });

  it('keeps the notice only for its attention', async () => {
    useAttentionStore.getState().showNotice({ attentionId: 'otra-atencion', text: 'Aviso ajeno' });
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/severidad` });
    expect(await screen.findByTestId('severity-stage')).toBeTruthy();
    expect(screen.queryByTestId('attention-notice')).toBeNull();
  });
});

describe('route /atencion/{id}/historial (P-13 under the persistent header, E-09)', () => {
  beforeEach(confirmedAtStageTwo);

  it('opens from the header on top of P-05, shows the table and comes back with «Volver»', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/resultado` });
    await fireEvent.press(await screen.findByTestId('header-action-history'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/historial`));
    expect(await screen.findByTestId('history-table')).toBeTruthy();
    expect(screen.getByTestId('history-row-3')).toBeTruthy();
    expect(mockLoadHistory).toHaveBeenCalledWith(ID, USER.id);
    expect(screen.getByTestId('header-level')).toHaveTextContent('Hospital de baja complejidad', {
      exact: false,
    });
    await fireEvent.press(screen.getByTestId('history-back'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/resultado`));
  });

  it('opens from P-06 and comes back to P-06', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/severidad` });
    await fireEvent.press(await screen.findByTestId('header-action-history'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/historial`));
    await fireEvent.press(await screen.findByTestId('history-back'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/severidad`));
    expect(await screen.findByTestId('severity-stage')).toBeTruthy();
  });

  it('opens over a reevaluation in progress without losing the draft', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/severidad` });
    await fireEvent.press(await screen.findByTestId('header-action-reevaluate'));
    await typeEvaluation();
    await fireEvent.press(screen.getByTestId('header-action-history'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/historial`));
    await fireEvent.press(await screen.findByTestId('history-back'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}/evaluacion`));
    expect((await screen.findByTestId('evaluation-bleeding-ml')).props.value).toBe('600');
  });

  it('does not open a second history on top of the one on screen', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/historial` });
    await fireEvent.press(await screen.findByTestId('header-action-history'));
    expect(screen).toHavePathname(`/atencion/${ID}/historial`);
  });

  it('goes to the summary with «Volver» when it was opened alone', async () => {
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/historial` });
    await fireEvent.press(await screen.findByTestId('history-back'));
    await waitFor(() => expect(screen).toHavePathname(`/atencion/${ID}`));
  });

  it('is read-only on a closed attention: the table opens and no action of the header does', async () => {
    mockLoad.mockResolvedValue({
      ...withEvaluation(),
      attention: closedAttention(),
      confirmed: true,
    });
    mockLoadHistory.mockResolvedValue(historyViewOf(undefined, false));
    await renderRouter(routes, { initialUrl: `/atencion/${ID}/historial` });
    expect(await screen.findByTestId('history-table')).toBeTruthy();
    expect(screen.queryByTestId('header-action-reevaluate')).toBeNull();
  });
});
