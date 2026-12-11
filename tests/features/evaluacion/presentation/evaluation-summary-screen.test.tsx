/**
 * Render tests for P-04 «Resumen antes de confirmar» (HU-03): the draft of P-03 in three blocks,
 * «Corregir datos» that gives it back untouched, «Confirmar» that saves once, a failed save that
 * keeps the draft and offers «Reintentar», each refusal of the service with its own text, and the
 * route opened without a draft (CA-03.9 to CA-03.12). The service of the attention is injected.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { createAppError } from '../../../../src/core/errors/app-error';
import { errorMessage } from '../../../../src/core/errors/error-catalog';
import type {
  ConfirmResult,
  EvaluationInput,
} from '../../../../src/features/atencion/application/clinical-flow-service';
import { useAttentionStore } from '../../../../src/features/atencion/presentation/attention-store';
import { AttentionReadOnlyProvider } from '../../../../src/features/atencion/presentation/read-only-context';
import { EvaluationSummaryScreen } from '../../../../src/features/evaluacion/presentation/components/evaluation-summary-screen';
import { useEvaluationDraftStore } from '../../../../src/features/evaluacion/presentation/evaluation-draft-store';
import { setText } from '../../../../src/features/evaluacion/presentation/evaluation-form';
import { EVALUATION_TEXTS } from '../../../../src/features/evaluacion/presentation/evaluation-texts';
import type { EvaluationSummaryServices } from '../../../../src/features/evaluacion/presentation/use-evaluation-summary';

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

const OK: ConfirmResult = {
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

const mockConfirm = jest.fn<Promise<ConfirmResult>, [EvaluationInput, (() => void)?]>();

const services: EvaluationSummaryServices = {
  previewShockIndex: (heartRate, systolic) =>
    heartRate !== null && systolic !== null && systolic > 0 ? heartRate / systolic : null,
  confirmEvaluation: (input, afterSave) => mockConfirm(input, afterSave),
};

const fillDraft = (): void => {
  const store = useEvaluationDraftStore.getState();
  store.begin('a-1');
  for (const [name, value] of [
    ['bleedingMl', '600'],
    ['systolic', '100'],
    ['diastolic', '60'],
    ['heartRate', '110'],
    ['temperature', '36,5'],
  ] as const) {
    store.update((form) => setText(form, name, value));
  }
  store.update((form) => ({ ...form, bleedingTime: 'LESS_THAN_2H', method: 'GRADUATED_BAG' }));
};

const renderScreen = async ({ closed = false }: { readonly closed?: boolean } = {}) => {
  const props = {
    attentionId: 'a-1',
    userId: 'user-1',
    onConfirmed: jest.fn(),
    onCorrect: jest.fn(),
    requestSync: jest.fn(),
  };
  const element: ReactElement = (
    <SafeAreaProvider initialMetrics={METRICS}>
      <AttentionReadOnlyProvider value={closed}>
        <EvaluationSummaryScreen {...props} services={services} />
      </AttentionReadOnlyProvider>
    </SafeAreaProvider>
  );
  await render(element);
  return props;
};

const spoken = (testID: string): string =>
  (screen.getByTestId(testID).props.accessibilityLabel as string | undefined) ?? '';

const disabled = (testID: string): unknown => screen.getByTestId(testID).props.accessibilityState;

const ok = (): ConfirmResult => OK;

beforeEach(() => {
  mockConfirm.mockReset();
  mockConfirm.mockImplementation(async (_input, afterSave) => {
    afterSave?.();
    return ok();
  });
  useEvaluationDraftStore.getState().clear();
  useAttentionStore.setState({ currentAttentionId: null, listVersion: 0 });
});

describe('P-04 · what it shows', () => {
  it('shows the draft in the three blocks, read-only (CA-03.9)', async () => {
    fillDraft();
    await renderScreen();
    expect(screen.getByRole('header', { name: EVALUATION_TEXTS.summaryTitle })).toBeTruthy();
    for (const block of ['bleeding', 'vitals', 'findings']) {
      expect(screen.getByTestId(`evaluation-summary-${block}`)).toBeTruthy();
    }
    expect(spoken('evaluation-summary-row-bleedingMl')).toBe('Volumen de sangrado: 600 mL');
    expect(spoken('evaluation-summary-row-method')).toBe(
      'Método de medición del sangrado: Bolsa graduada',
    );
    expect(spoken('evaluation-summary-row-systolic')).toBe('TAS: 100 mmHg');
    expect(spoken('evaluation-summary-row-heartRate')).toBe('FC: 110 lpm');
    expect(spoken('evaluation-summary-row-temperatureTenthsC')).toBe('Temperatura: 36,5 °C');
    expect(spoken('evaluation-summary-row-skinColor')).toBe('Color de la piel: Sin dato');
    expect(screen.queryByTestId('evaluation-bleeding-ml')).toBeNull();
  });

  it('shows the shock index calculated from the draft', async () => {
    fillDraft();
    await renderScreen();
    expect(screen.getByTestId('shock-index-value')).toHaveTextContent('1,10');
  });

  it('has «Confirmar» and «Corregir datos»', async () => {
    fillDraft();
    await renderScreen();
    expect(screen.getByTestId('evaluation-summary-confirm')).toBeTruthy();
    expect(screen.getByTestId('evaluation-summary-correct')).toBeTruthy();
  });
});

describe('P-04 · «Corregir datos»', () => {
  it('goes back to P-03 without saving and keeps the draft', async () => {
    fillDraft();
    const props = await renderScreen();
    await fireEvent.press(screen.getByTestId('evaluation-summary-correct'));
    expect(props.onCorrect).toHaveBeenCalledTimes(1);
    expect(mockConfirm).not.toHaveBeenCalled();
    expect(useEvaluationDraftStore.getState().form.texts.bleedingMl).toBe('600');
  });
});

describe('P-04 · «Confirmar»', () => {
  it('saves the draft with the user and goes where the engine said', async () => {
    fillDraft();
    const props = await renderScreen();
    await fireEvent.press(screen.getByTestId('evaluation-summary-confirm'));
    await waitFor(() => expect(props.onConfirmed).toHaveBeenCalledWith('P05'));
    expect(mockConfirm).toHaveBeenCalledTimes(1);
    const [input, afterSave] = mockConfirm.mock.calls[0]!;
    expect(input.attentionId).toBe('a-1');
    expect(input.userId).toBe('user-1');
    expect(input.draft).toMatchObject({
      bleedingMl: 600,
      systolic: 100,
      diastolic: 60,
      heartRate: 110,
    });
    // La pasada de sincronización se pide después de guardar (CA-03.12).
    expect(afterSave).toBe(props.requestSync);
  });

  it('throws the draft away and tells the home screen to read its list again', async () => {
    fillDraft();
    await renderScreen();
    await fireEvent.press(screen.getByTestId('evaluation-summary-confirm'));
    await waitFor(() => expect(useEvaluationDraftStore.getState().attentionId).toBeNull());
    expect(useAttentionStore.getState().listVersion).toBe(1);
  });

  it('keeps showing the draft while the navigation finishes', async () => {
    fillDraft();
    const props = await renderScreen();
    await fireEvent.press(screen.getByTestId('evaluation-summary-confirm'));
    await waitFor(() => expect(props.onConfirmed).toHaveBeenCalled());
    expect(screen.queryByTestId('evaluation-summary-empty')).toBeNull();
    expect(screen.getByTestId('evaluation-summary-row-bleedingMl')).toBeTruthy();
    expect(disabled('evaluation-summary-confirm')).toMatchObject({ disabled: true });
  });

  it('saves once with a double tap (CA-03.12)', async () => {
    fillDraft();
    let finish: (result: ConfirmResult) => void = () => undefined;
    mockConfirm.mockImplementation(
      () => new Promise<ConfirmResult>((resolve) => (finish = resolve)),
    );
    await renderScreen();
    await fireEvent.press(screen.getByTestId('evaluation-summary-confirm'));
    await fireEvent.press(screen.getByTestId('evaluation-summary-confirm'));
    expect(mockConfirm).toHaveBeenCalledTimes(1);
    expect(disabled('evaluation-summary-correct')).toMatchObject({ disabled: true });
    await act(async () => finish(OK));
  });

  it('keeps the draft and offers «Reintentar» when saving fails (CA-03.11)', async () => {
    fillDraft();
    mockConfirm.mockRejectedValueOnce(createAppError('storage', 'boom'));
    const props = await renderScreen();
    await fireEvent.press(screen.getByTestId('evaluation-summary-confirm'));
    expect(await screen.findByText(EVALUATION_TEXTS.saveError)).toBeTruthy();
    expect(props.onConfirmed).not.toHaveBeenCalled();
    expect(useEvaluationDraftStore.getState().form.texts.bleedingMl).toBe('600');
    await fireEvent.press(screen.getByText('Reintentar'));
    await waitFor(() => expect(props.onConfirmed).toHaveBeenCalledTimes(1));
    expect(mockConfirm).toHaveBeenCalledTimes(2);
  });

  it('says a full disk with its own text', async () => {
    fillDraft();
    mockConfirm.mockRejectedValueOnce(createAppError('storage-full', 'disk full'));
    await renderScreen();
    await fireEvent.press(screen.getByTestId('evaluation-summary-confirm'));
    expect(await screen.findByText(errorMessage('N-27'))).toBeTruthy();
  });

  it.each([
    ['ATENCION_CERRADA', EVALUATION_TEXTS.closed],
    ['ATENCION_NO_ENCONTRADA', EVALUATION_TEXTS.notFound],
    ['DATOS_PACIENTE_INCOMPLETOS', EVALUATION_TEXTS.patientDataMissing],
    ['LIMITE_DE_MEDICIONES', EVALUATION_TEXTS.limitReached],
    ['REGLAS_NO_DISPONIBLES', EVALUATION_TEXTS.rulesUnavailable],
  ] as const)('says each refusal of the service with its own text: %s', async (error, text) => {
    fillDraft();
    mockConfirm.mockResolvedValueOnce({ ok: false, error });
    const props = await renderScreen();
    await fireEvent.press(screen.getByTestId('evaluation-summary-confirm'));
    expect(await screen.findByText(text)).toBeTruthy();
    expect(props.onConfirmed).not.toHaveBeenCalled();
  });

  it('says the evaluation is no longer valid when the service finds it so', async () => {
    fillDraft();
    mockConfirm.mockResolvedValueOnce({
      ok: false,
      error: 'EVALUACION_INVALIDA',
      issues: {
        missing: [],
        crossError: false,
        typeErrors: [],
        ceilings: [],
        rangeWarnings: [],
        messages: [],
      },
    });
    await renderScreen();
    await fireEvent.press(screen.getByTestId('evaluation-summary-confirm'));
    expect(await screen.findByText(EVALUATION_TEXTS.invalid)).toBeTruthy();
  });
});

describe('P-04 · without a draft or on a closed attention', () => {
  it('says there is nothing to review and only offers to go back to P-03', async () => {
    const props = await renderScreen();
    expect(screen.getByTestId('evaluation-summary-empty')).toHaveTextContent(
      EVALUATION_TEXTS.emptyDraft,
    );
    expect(screen.queryByTestId('evaluation-summary-confirm')).toBeNull();
    await fireEvent.press(screen.getByTestId('evaluation-summary-correct'));
    expect(props.onCorrect).toHaveBeenCalledTimes(1);
  });

  it('does not use the draft of another attention', async () => {
    useEvaluationDraftStore.getState().begin('other');
    useEvaluationDraftStore.getState().update((form) => setText(form, 'bleedingMl', '500'));
    await renderScreen();
    expect(screen.getByTestId('evaluation-summary-empty')).toBeTruthy();
  });

  it('offers no confirmation on a closed attention', async () => {
    fillDraft();
    await renderScreen({ closed: true });
    expect(screen.getByTestId('evaluation-summary-closed')).toBeTruthy();
    expect(screen.queryByTestId('evaluation-summary-confirm')).toBeNull();
    expect(screen.getByTestId('evaluation-summary-correct')).toBeTruthy();
  });
});
