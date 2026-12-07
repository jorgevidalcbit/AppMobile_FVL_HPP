/**
 * Render tests for P-05 «Resultado del diagnóstico» (HU-04): the banner of each result with the
 * texts of the engine, the criterion with its signs, the contact notice and the confirmation time;
 * the actions of each result («Ver severidad»; «Reevaluar» and «Cerrar atención»; «Evaluación
 * clínica»); the confirmation of the closing (MSG-31) that closes once, refuses with its own text and
 * keeps the attention open on failure; a closed attention in read-only mode; and the loading, the
 * missing rules, the missing attention and the failed read with «Reintentar» (CA-04.1 to CA-04.12).
 * The box «Probabilidad de muerte» of HU-09 (CA-09.1, CA-09.5, CA-09.8) is read here too. The service
 * of the attention is injected.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { createAppError } from '../../../../src/core/errors/app-error';
import { errorMessage } from '../../../../src/core/errors/error-catalog';
import type {
  CloseInput,
  CloseResult,
  LoadDiagnosisResult,
} from '../../../../src/features/atencion/application/clinical-flow-service';
import { useAttentionStore } from '../../../../src/features/atencion/presentation/attention-store';
import { DiagnosisScreen } from '../../../../src/features/evaluacion/presentation/diagnosis/diagnosis-screen';
import { DIAGNOSIS_TEXTS } from '../../../../src/features/evaluacion/presentation/diagnosis/diagnosis-texts';
import type { CloseAttentionServices } from '../../../../src/features/evaluacion/presentation/diagnosis/use-close-attention';
import type { ContactServices } from '../../../../src/features/atencion/infrastructure/attention-services';
import type { DiagnosisServices } from '../../../../src/features/evaluacion/presentation/diagnosis/use-diagnosis';
import {
  createFakeContactServices,
  type FakeContactServices,
} from '../../../support/contact-fakes';
import {
  confirmedByB,
  confirmedDiagnosis,
  deathFactorsOf,
  notMetDiagnosis,
  viewOf,
} from '../../../support/diagnosis-views';

const mockLoad = jest.fn<Promise<LoadDiagnosisResult>, [string, string]>();
const mockClose = jest.fn<Promise<CloseResult>, [CloseInput, (() => void)?]>();

jest.mock('../../../../src/features/atencion/infrastructure/attention-services', () => ({
  getEvaluationServices: () => {
    throw new Error('these tests inject the services');
  },
}));

jest.setTimeout(30_000);

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

// El aviso de contacto con el Hospital Padrino (HU-13) se prueba en `contact-panel.test.tsx`; aquí basta
// con que la pantalla lo muestre.
let contact: FakeContactServices;

const makeServices = (): DiagnosisServices & CloseAttentionServices & ContactServices => ({
  loadDiagnosis: (attentionId, userId) => mockLoad(attentionId, userId),
  closeAttention: (input, afterSave) => mockClose(input, afterSave),
  loadContactPrompt: (attentionId, userId, screenId) =>
    contact.loadContactPrompt(attentionId, userId, screenId),
  registerContact: (input, afterSave) => contact.registerContact(input, afterSave),
});

const renderScreen = async () => {
  const handlers = {
    onViewSeverity: jest.fn(),
    onEvaluate: jest.fn(),
    onBack: jest.fn(),
    onClosed: jest.fn(),
    requestSync: jest.fn(),
  };
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <DiagnosisScreen attentionId="a-1" userId="user-1" services={makeServices()} {...handlers} />
    </SafeAreaProvider>,
  );
  return handlers;
};

const ACTIONS = [
  'diagnosis-view-severity',
  'diagnosis-reevaluate',
  'diagnosis-close',
  'diagnosis-evaluate',
] as const;

const offered = (): string[] => ACTIONS.filter((id) => screen.queryByTestId(id) !== null);

beforeEach(() => {
  contact = createFakeContactServices();
  mockLoad.mockReset();
  mockClose.mockReset();
  mockClose.mockResolvedValue({ ok: true });
  useAttentionStore.setState({ currentAttentionId: null, listVersion: 0 });
});

describe('P-05 · loading', () => {
  it('says it is reading while the result arrives, and asks for the attention of the user', async () => {
    mockLoad.mockImplementation(() => new Promise(() => undefined));
    await renderScreen();
    expect(screen.getByTestId('diagnosis-loading')).toHaveTextContent(DIAGNOSIS_TEXTS.loading, {
      exact: false,
    });
    expect(mockLoad).toHaveBeenCalledWith('a-1', 'user-1');
    expect(offered()).toEqual([]);
  });
});

describe('P-05 · A · hemorragia confirmada (CA-04.1, CA-04.2)', () => {
  it('shows the alert with the text of the engine, the criterion, the contact notice and the time', async () => {
    mockLoad.mockResolvedValue(viewOf(confirmedDiagnosis()));
    await renderScreen();
    expect(await screen.findByTestId('diagnosis-title')).toHaveTextContent(
      'Hemorragia confirmada',
      { exact: false },
    );
    expect(screen.getByTestId('diagnosis-message')).toHaveTextContent(
      'Hemorragia posparto confirmada (A). Determine la severidad.',
      { exact: false },
    );
    expect(screen.getByTestId('diagnosis-criterion')).toHaveTextContent(
      'Criterio A: volumen de 500 mL o más.',
      { exact: false },
    );
    expect(await screen.findByTestId('diagnosis-contact-notice')).toHaveTextContent(
      'Comuníquese con el Hospital Padrino.',
      { exact: false },
    );
    expect(screen.getByTestId('diagnosis-confirmed-at')).toHaveTextContent(
      'Hora de confirmación: 22:30',
      { exact: false },
    );
  });

  it('is announced at once as an alert, not only by color', async () => {
    mockLoad.mockResolvedValue(viewOf(confirmedDiagnosis()));
    await renderScreen();
    const banner = await screen.findByTestId('diagnosis-banner');
    expect(banner.props.accessibilityRole).toBe('alert');
    expect(banner.props.accessibilityLiveRegion).toBe('assertive');
    expect(banner.props.accessibilityLabel).toContain('Hemorragia confirmada');
  });

  it('offers «Ver severidad» only, and opens the severity with it', async () => {
    mockLoad.mockResolvedValue(viewOf(confirmedDiagnosis()));
    const handlers = await renderScreen();
    await fireEvent.press(await screen.findByTestId('diagnosis-view-severity'));
    expect(handlers.onViewSeverity).toHaveBeenCalledTimes(1);
    expect(offered()).toEqual(['diagnosis-view-severity']);
    expect(screen.queryByTestId('diagnosis-close')).toBeNull();
  });

  it('says criterion B with the abnormal signs of the measurement that confirmed it', async () => {
    mockLoad.mockResolvedValue(viewOf(confirmedByB(['TAS <100', 'FC >100'])));
    await renderScreen();
    expect(await screen.findByTestId('diagnosis-criterion')).toHaveTextContent(
      'Criterio B: volumen de 300 mL o más con al menos un signo anormal: TAS <100, FC >100.',
      { exact: false },
    );
    expect(screen.getByTestId('diagnosis-message')).toHaveTextContent('(B)', { exact: false });
  });
});

describe('P-05 · the box «Probabilidad de muerte» (HU-09)', () => {
  const FACTOR_IDS = [
    'third-stage',
    'hemoglobin',
    'shock-index',
    'base-deficit',
    'management-delay',
    'major-surgery',
    'fibrinogen',
  ] as const;

  it('lists the seven factors once the HPP is confirmed (CA-09.1)', async () => {
    mockLoad.mockResolvedValue(viewOf(confirmedDiagnosis()));
    await renderScreen();
    expect(await screen.findByTestId('death-factors')).toBeTruthy();
    FACTOR_IDS.forEach((id) => expect(screen.getByTestId(`death-factor-${id}`)).toBeTruthy());
    expect(screen.getByTestId('death-factors-summary')).toHaveTextContent(
      'Ningún factor marcado con los datos de la última medición.',
      { exact: false },
    );
  });

  it('marks the highlighted factors as «Presente» by text and announces them as «presente» (CA-09.8)', async () => {
    mockLoad.mockResolvedValue(
      viewOf(confirmedDiagnosis({ deathFactors: deathFactorsOf(['hemoglobin', 'shock-index']) })),
    );
    await renderScreen();
    expect(await screen.findByTestId('death-factor-hemoglobin-badge')).toHaveTextContent(
      'Presente',
    );
    expect(screen.getByTestId('death-factor-shock-index-badge')).toHaveTextContent('Presente');
    expect(screen.getByTestId('death-factor-hemoglobin').props.accessibilityLabel).toBe(
      'Hemoglobina menor o igual a 10: presente',
    );
    expect(screen.getByTestId('death-factor-shock-index').props.accessibilityLabel).toBe(
      'IC mayor a 1,4: presente',
    );
    expect(screen.getByTestId('death-factors-summary')).toHaveTextContent(
      '2 factores presentes según la última medición.',
      { exact: false },
    );
  });

  it('lists the five factors without field unmarked and says so, never as present (CA-09.5)', async () => {
    mockLoad.mockResolvedValue(
      viewOf(confirmedDiagnosis({ deathFactors: deathFactorsOf(['hemoglobin']) })),
    );
    await renderScreen();
    await screen.findByTestId('death-factors');
    (
      ['third-stage', 'base-deficit', 'management-delay', 'major-surgery', 'fibrinogen'] as const
    ).forEach((id) => {
      expect(screen.getByTestId(`death-factor-${id}-badge`)).toHaveTextContent(
        'Sin dato en la app',
      );
      expect(screen.getByTestId(`death-factor-${id}`).props.accessibilityLabel).not.toContain(
        'presente',
      );
    });
    expect(screen.getByTestId('death-factors-note')).toBeTruthy();
  });

  it('draws no box with «No cumple» and none without a result', async () => {
    mockLoad.mockResolvedValue(viewOf(notMetDiagnosis()));
    await renderScreen();
    await screen.findByTestId('diagnosis-banner');
    expect(screen.queryByTestId('death-factors')).toBeNull();
  });

  it('keeps the box on a closed attention, read-only (CA-09.7)', async () => {
    mockLoad.mockResolvedValue(viewOf(confirmedDiagnosis(), false));
    await renderScreen();
    expect(await screen.findByTestId('death-factors')).toBeTruthy();
    expect(offered()).toEqual([]);
  });
});

describe('P-05 · B · no cumple con la definición (CA-04.8, CA-04.9)', () => {
  beforeEach(() => {
    mockLoad.mockResolvedValue(viewOf(notMetDiagnosis()));
  });

  it('shows the informative banner with the text of the engine and nothing of a confirmation', async () => {
    await renderScreen();
    expect(await screen.findByTestId('diagnosis-title')).toHaveTextContent(
      'No cumple con la definición',
      { exact: false },
    );
    expect(screen.getByTestId('diagnosis-message')).toHaveTextContent(
      'Continúe la vigilancia clínica.',
      { exact: false },
    );
    expect(screen.getByTestId('diagnosis-banner').props.accessibilityRole).not.toBe('alert');
    expect(screen.getByTestId('diagnosis-banner').props.accessibilityLiveRegion).toBe('polite');
    expect(screen.queryByTestId('diagnosis-criterion')).toBeNull();
    expect(screen.queryByTestId('diagnosis-contact-notice')).toBeNull();
    expect(screen.queryByTestId('diagnosis-confirmed-at')).toBeNull();
  });

  it('offers «Reevaluar» and «Cerrar atención», with their names for the screen reader', async () => {
    await renderScreen();
    await screen.findByTestId('diagnosis-reevaluate');
    expect(offered()).toEqual(['diagnosis-reevaluate', 'diagnosis-close']);
    expect(screen.getByTestId('diagnosis-reevaluate').props.accessibilityLabel).toBe('Reevaluar');
    expect(screen.getByTestId('diagnosis-close').props.accessibilityLabel).toBe('Cerrar atención');
  });

  it('opens a new evaluation with «Reevaluar»', async () => {
    const handlers = await renderScreen();
    await fireEvent.press(await screen.findByTestId('diagnosis-reevaluate'));
    expect(handlers.onEvaluate).toHaveBeenCalledTimes(1);
  });
});

describe('P-05 · «Volver al resumen»', () => {
  it.each([
    ['A', viewOf(confirmedDiagnosis())],
    ['B', viewOf(notMetDiagnosis())],
    ['a result that is not there', viewOf(null)],
    ['a closed attention', viewOf(notMetDiagnosis(), false)],
  ] as const)('is offered with %s and goes back to the summary', async (_title, view) => {
    mockLoad.mockResolvedValue(view);
    const handlers = await renderScreen();
    await fireEvent.press(await screen.findByTestId('diagnosis-back'));
    expect(handlers.onBack).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('diagnosis-back').props.accessibilityLabel).toBe('Volver al resumen');
  });

  it('is offered when the attention is not found and when the result cannot be read', async () => {
    mockLoad.mockResolvedValueOnce({ ok: false, error: 'ATENCION_NO_ENCONTRADA' });
    const handlers = await renderScreen();
    await fireEvent.press(await screen.findByTestId('diagnosis-back'));
    expect(handlers.onBack).toHaveBeenCalledTimes(1);
  });

  it('is disabled while the closing is saved, so the user cannot leave halfway', async () => {
    mockLoad.mockResolvedValue(viewOf(notMetDiagnosis()));
    mockClose.mockImplementation(() => new Promise(() => undefined));
    await renderScreen();
    await fireEvent.press(await screen.findByTestId('diagnosis-close'));
    await fireEvent.press(await screen.findByTestId('diagnosis-close-confirm'));
    expect(screen.getByTestId('diagnosis-back').props.accessibilityState).toMatchObject({
      disabled: true,
    });
  });
});

describe('P-05 · closing the attention (MSG-31, V-34)', () => {
  beforeEach(() => {
    mockLoad.mockResolvedValue(viewOf(notMetDiagnosis()));
  });

  it('asks «¿Confirma el cierre de la atención?» first and closes nothing yet', async () => {
    await renderScreen();
    expect(screen.queryByTestId('diagnosis-close-dialog')).toBeNull();
    await fireEvent.press(await screen.findByTestId('diagnosis-close'));
    expect(await screen.findByText('¿Confirma el cierre de la atención?')).toBeTruthy();
    expect(screen.getByTestId('diagnosis-close-confirm')).toBeTruthy();
    expect(screen.getByTestId('diagnosis-close-cancel')).toBeTruthy();
    expect(mockClose).not.toHaveBeenCalled();
  });

  it('keeps the attention open with «Cancelar»', async () => {
    const handlers = await renderScreen();
    await fireEvent.press(await screen.findByTestId('diagnosis-close'));
    await fireEvent.press(await screen.findByTestId('diagnosis-close-cancel'));
    await waitFor(() => expect(screen.queryByTestId('diagnosis-close-confirm')).toBeNull());
    expect(mockClose).not.toHaveBeenCalled();
    expect(handlers.onClosed).not.toHaveBeenCalled();
    expect(screen.getByTestId('diagnosis-close')).toBeTruthy();
  });

  it('closes with «Cerrar» for the user of the session, asks for the sync pass and leaves', async () => {
    const handlers = await renderScreen();
    await fireEvent.press(await screen.findByTestId('diagnosis-close'));
    await fireEvent.press(await screen.findByTestId('diagnosis-close-confirm'));
    await waitFor(() => expect(handlers.onClosed).toHaveBeenCalledTimes(1));
    expect(mockClose).toHaveBeenCalledTimes(1);
    expect(mockClose.mock.calls[0]?.[0]).toEqual({ attentionId: 'a-1', userId: 'user-1' });
    expect(mockClose.mock.calls[0]?.[1]).toBe(handlers.requestSync);
    // El inicio vuelve a leer su lista de atenciones abiertas.
    expect(useAttentionStore.getState().listVersion).toBe(1);
  });

  it('closes once with a double tap while it saves, and disables the buttons meanwhile', async () => {
    let finish: (result: CloseResult) => void = () => undefined;
    mockClose.mockImplementation(
      () =>
        new Promise<CloseResult>((resolve) => {
          finish = resolve;
        }),
    );
    const handlers = await renderScreen();
    await fireEvent.press(await screen.findByTestId('diagnosis-close'));
    const confirm = await screen.findByTestId('diagnosis-close-confirm');
    await fireEvent.press(confirm);
    await fireEvent.press(confirm);
    expect(mockClose).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('diagnosis-close-confirm').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(screen.getByTestId('diagnosis-close-cancel').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    finish({ ok: true });
    await waitFor(() => expect(handlers.onClosed).toHaveBeenCalledTimes(1));
  });

  it.each([
    ['CIERRE_NO_PERMITIDO', DIAGNOSIS_TEXTS.closeNotAllowed],
    ['ATENCION_CERRADA', DIAGNOSIS_TEXTS.alreadyClosed],
    ['ATENCION_NO_ENCONTRADA', DIAGNOSIS_TEXTS.notFound],
    ['REGLAS_NO_DISPONIBLES', DIAGNOSIS_TEXTS.rulesUnavailable],
  ] as const)('says %s with its own text and keeps the attention open', async (error, text) => {
    mockClose.mockResolvedValue({ ok: false, error });
    const handlers = await renderScreen();
    await fireEvent.press(await screen.findByTestId('diagnosis-close'));
    await fireEvent.press(await screen.findByTestId('diagnosis-close-confirm'));
    expect(await screen.findByText(text)).toBeTruthy();
    expect(handlers.onClosed).not.toHaveBeenCalled();
    expect(screen.queryByTestId('diagnosis-close-confirm')).toBeNull();
    expect(useAttentionStore.getState().listVersion).toBe(0);
  });

  it('says that the disk is full when it is, and lets the user try again', async () => {
    mockClose.mockRejectedValueOnce(createAppError('storage-full', 'lleno'));
    const handlers = await renderScreen();
    await fireEvent.press(await screen.findByTestId('diagnosis-close'));
    await fireEvent.press(await screen.findByTestId('diagnosis-close-confirm'));
    expect(await screen.findByText(errorMessage('N-27'))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('diagnosis-close'));
    await fireEvent.press(await screen.findByTestId('diagnosis-close-confirm'));
    await waitFor(() => expect(handlers.onClosed).toHaveBeenCalledTimes(1));
    expect(mockClose).toHaveBeenCalledTimes(2);
  });

  it('says the general text for any other failure of the save', async () => {
    mockClose.mockRejectedValueOnce(new Error('falla'));
    await renderScreen();
    await fireEvent.press(await screen.findByTestId('diagnosis-close'));
    await fireEvent.press(await screen.findByTestId('diagnosis-close-confirm'));
    expect(await screen.findByText(DIAGNOSIS_TEXTS.closeError)).toBeTruthy();
  });
});

describe('P-05 · without a result (CA-04.11)', () => {
  it('says there is no confirmed evaluation yet and offers the clinical evaluation', async () => {
    mockLoad.mockResolvedValue(viewOf(null));
    const handlers = await renderScreen();
    expect(await screen.findByTestId('diagnosis-undetermined')).toHaveTextContent(
      DIAGNOSIS_TEXTS.undetermined,
      { exact: false },
    );
    expect(offered()).toEqual(['diagnosis-evaluate']);
    await fireEvent.press(screen.getByTestId('diagnosis-evaluate'));
    expect(handlers.onEvaluate).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('diagnosis-banner')).toBeNull();
  });
});

describe('P-05 · a closed attention', () => {
  it('shows the result and offers nothing that changes the attention', async () => {
    mockLoad.mockResolvedValue(viewOf(notMetDiagnosis(), false));
    await renderScreen();
    expect(await screen.findByTestId('diagnosis-title')).toHaveTextContent(
      'No cumple con la definición',
      { exact: false },
    );
    expect(screen.getByTestId('diagnosis-closed-note')).toHaveTextContent(
      DIAGNOSIS_TEXTS.closedNote,
      { exact: false },
    );
    expect(offered()).toEqual([]);
  });
});

describe('P-05 · what goes wrong', () => {
  it('says the attention is not on this device, with no retry', async () => {
    mockLoad.mockResolvedValue({ ok: false, error: 'ATENCION_NO_ENCONTRADA' });
    await renderScreen();
    expect(await screen.findByTestId('diagnosis-error')).toHaveTextContent(
      DIAGNOSIS_TEXTS.notFound,
      { exact: false },
    );
    expect(screen.queryByTestId('diagnosis-retry')).toBeNull();
  });

  it('says the rules are not available and offers «Reintentar»', async () => {
    mockLoad.mockResolvedValue({ ok: false, error: 'REGLAS_NO_DISPONIBLES' });
    await renderScreen();
    expect(await screen.findByTestId('diagnosis-rules-unavailable')).toHaveTextContent(
      DIAGNOSIS_TEXTS.rulesUnavailable,
      { exact: false },
    );
    expect(screen.getByTestId('diagnosis-retry')).toBeTruthy();
  });

  it('says it could not read when the storage fails, and reads again with «Reintentar»', async () => {
    mockLoad.mockRejectedValueOnce(new Error('no abre'));
    mockLoad.mockResolvedValueOnce(viewOf(confirmedDiagnosis()));
    await renderScreen();
    expect(await screen.findByTestId('diagnosis-error')).toHaveTextContent(
      DIAGNOSIS_TEXTS.readError,
      { exact: false },
    );
    await fireEvent.press(screen.getByTestId('diagnosis-retry'));
    expect(await screen.findByTestId('diagnosis-title')).toHaveTextContent(
      'Hemorragia confirmada',
      { exact: false },
    );
    expect(mockLoad).toHaveBeenCalledTimes(2);
  });
});
