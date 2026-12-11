/**
 * Render tests for P-03 «Evaluación clínica» (HU-03): the three blocks and their fields, the live
 * shock index, the review that goes on to P-04 only when it passes, the messages under the fields
 * (MSG-02, MSG-04, MSG-05, ceilings and unreadable numbers), the informative notice of the engine
 * (MSG-06), the exclusive hemoglobin boxes, the rules unavailable, a closed attention and a double
 * tap that reviews once (CA-03.1 to CA-03.9, CA-03.13). The service of the attention is injected:
 * nothing clinical is decided here.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Dimensions, Keyboard, Platform, StyleSheet, type KeyboardEvent } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type {
  EvaluationInput,
  EvaluationIssues,
  ReviewResult,
  ShowResult,
} from '../../../../src/features/atencion/application/clinical-flow-service';
import { AttentionReadOnlyProvider } from '../../../../src/features/atencion/presentation/read-only-context';
import { EvaluationScreen } from '../../../../src/features/evaluacion/presentation/components/evaluation-screen';
import { zoomedImageWidth } from '../../../../src/features/evaluacion/presentation/components/shock-index-reference';
import { useEvaluationDraftStore } from '../../../../src/features/evaluacion/presentation/evaluation-draft-store';
import {
  EVALUATION_TEXTS,
  SHOCK_INDEX_REFERENCE_LABEL,
} from '../../../../src/features/evaluacion/presentation/evaluation-texts';
import type { EvaluationFormServices } from '../../../../src/features/evaluacion/presentation/use-evaluation-form';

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

const mockReview = jest.fn<Promise<ReviewResult>, [EvaluationInput]>();
const mockShow = jest.fn<ShowResult, [unknown]>();

const services: EvaluationFormServices = {
  previewShockIndex: (heartRate, systolic) =>
    heartRate !== null && systolic !== null && systolic > 0 ? heartRate / systolic : null,
  showEvaluation: (draft) => mockShow(draft),
  reviewEvaluation: (input) => mockReview(input),
};

const invalid = (issues: Partial<EvaluationIssues>): ReviewResult => ({
  ok: false,
  kind: 'invalid',
  issues: {
    missing: [],
    crossError: false,
    typeErrors: [],
    ceilings: [],
    rangeWarnings: [],
    messages: [],
    ...issues,
  },
});

const renderScreen = async ({ closed = false }: { readonly closed?: boolean } = {}) => {
  const props = {
    attentionId: 'a-1',
    userId: 'user-1',
    onReviewed: jest.fn(),
    onCancel: jest.fn(),
  };
  const element: ReactElement = (
    <SafeAreaProvider initialMetrics={METRICS}>
      <AttentionReadOnlyProvider value={closed}>
        <EvaluationScreen {...props} services={services} />
      </AttentionReadOnlyProvider>
    </SafeAreaProvider>
  );
  await render(element);
  await screen.findByTestId('evaluation-bleeding-ml');
  return props;
};

const type = async (testID: string, value: string): Promise<void> => {
  await fireEvent.changeText(screen.getByTestId(testID), value);
};

const typeRequired = async (): Promise<void> => {
  await type('evaluation-bleeding-ml', '600');
  await fireEvent.press(screen.getByTestId('evaluation-bleeding-time-LESS_THAN_2H'));
  await type('evaluation-systolic', '100');
  await type('evaluation-diastolic', '60');
  await type('evaluation-heart-rate', '110');
};

const review = async (): Promise<void> => {
  await fireEvent.press(screen.getByTestId('evaluation-review'));
};

const expectError = (testID: string, text: string): void => {
  expect(screen.getByTestId(`${testID}-error`)).toHaveTextContent(text, { exact: false });
};

const checked = (testID: string): unknown => screen.getByTestId(testID).props.accessibilityState;

beforeEach(() => {
  mockReview.mockReset();
  mockReview.mockResolvedValue({ ok: true, shockIndex: 1.1 });
  mockShow.mockReset();
  mockShow.mockReturnValue({ ok: true, notices: [] });
  useEvaluationDraftStore.getState().clear();
});

describe('P-03 · what it shows', () => {
  it('has the three blocks and the fields of each one (CA-03.1)', async () => {
    await renderScreen();
    expect(screen.getByRole('header', { name: 'Evaluación clínica' })).toBeTruthy();
    for (const block of ['evaluation-bleeding', 'evaluation-vitals', 'evaluation-findings']) {
      expect(screen.getByTestId(block)).toBeTruthy();
    }
    expect(screen.getByLabelText(/Volumen de sangrado en mililitros/)).toBeTruthy();
    expect(screen.getByLabelText(/TAS, presión arterial sistólica/)).toBeTruthy();
    expect(screen.getByLabelText(/TAD, presión arterial diastólica/)).toBeTruthy();
    expect(screen.getByLabelText(/FC, frecuencia cardíaca/)).toBeTruthy();
    expect(screen.getByLabelText(/Temperatura en grados Celsius/)).toBeTruthy();
  });

  it('marks the required data as required and the temperature as optional', async () => {
    await renderScreen();
    expect(screen.getByLabelText(/Volumen de sangrado en mililitros, obligatorio/)).toBeTruthy();
    expect(screen.getByLabelText(/TAS.*, obligatorio/)).toBeTruthy();
    expect(screen.getByLabelText(/FC.*, obligatorio/)).toBeTruthy();
    expect(screen.getByLabelText('Temperatura en grados Celsius')).toBeTruthy();
  });

  it('names the three vital signs as the approved document does (HUHPP_003)', async () => {
    await renderScreen();
    expect(screen.getByText(/Presión arterial sistólica \(TAS\)/)).toBeTruthy();
    expect(screen.getByText(/Presión arterial diastólica \(TAD\)/)).toBeTruthy();
    expect(screen.getByText(/Frecuencia cardíaca \(FC\)/)).toBeTruthy();
  });

  it('offers the graduated bag with its capacity and its graduation (HUHPP_003)', async () => {
    await renderScreen();
    expect(
      screen.getByLabelText('Bolsa graduada (1,5 litros con graduación cada 100 mL)'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Peso de compresas')).toBeTruthy();
    expect(screen.getByLabelText('Estimación visual')).toBeTruthy();
  });

  it('tells when to choose each option of the abnormal uterine tone (HUHPP_003)', async () => {
    await renderScreen();
    const yes = screen.getByLabelText('Seleccione "Sí" si el útero está blando o atónico');
    const no = screen.getByLabelText('Seleccione "No" si el útero está firme');
    expect(yes).toBeTruthy();
    expect(no).toBeTruthy();
    expect(checked('evaluation-uterine-tone-yes')).toMatchObject({ checked: false });
    await fireEvent.press(yes);
    expect(checked('evaluation-uterine-tone-yes')).toMatchObject({ checked: true });
    expect(checked('evaluation-uterine-tone-no')).toMatchObject({ checked: false });
  });

  it('has no field for the respiratory rate (CA-03.8)', async () => {
    await renderScreen();
    expect(screen.queryByLabelText(/respiratoria/i)).toBeNull();
    expect(screen.queryByText(/respiratoria/i)).toBeNull();
    expect(screen.queryByText(/\bFR\b/)).toBeNull();
  });

  it('uses number keyboards and a decimal keyboard for temperature and hemoglobin', async () => {
    await renderScreen();
    expect(screen.getByTestId('evaluation-bleeding-ml').props.keyboardType).toBe('number-pad');
    expect(screen.getByTestId('evaluation-systolic').props.keyboardType).toBe('number-pad');
    expect(screen.getByTestId('evaluation-temperature').props.keyboardType).toBe('decimal-pad');
    expect(screen.getByTestId('evaluation-hemoglobin').props.keyboardType).toBe('decimal-pad');
  });

  it('starts with the options unanswered and the shock index without a value', async () => {
    await renderScreen();
    expect(checked('evaluation-bleeding-time-LESS_THAN_2H')).toMatchObject({ checked: false });
    expect(screen.getByTestId('shock-index-value')).toHaveTextContent('—', { exact: false });
  });

  it('has the main button and a way back', async () => {
    await renderScreen();
    expect(screen.getByText('Revisar y confirmar')).toBeTruthy();
    expect(screen.getByTestId('evaluation-cancel')).toBeTruthy();
  });
});

describe('P-03 · shock index in real time (CA-03.2)', () => {
  it('shows the index with a comma and two decimals once the FC and the TAS exist', async () => {
    await renderScreen();
    await type('evaluation-heart-rate', '110');
    expect(screen.getByTestId('shock-index-value')).toHaveTextContent('—', { exact: false });
    await type('evaluation-systolic', '100');
    expect(screen.getByTestId('shock-index-value')).toHaveTextContent('1,10', { exact: false });
  });

  it('follows every change and goes back to «—» when a datum is erased', async () => {
    await renderScreen();
    await type('evaluation-heart-rate', '120');
    await type('evaluation-systolic', '90');
    expect(screen.getByTestId('shock-index-value')).toHaveTextContent('1,33', { exact: false });
    await type('evaluation-systolic', '120');
    expect(screen.getByTestId('shock-index-value')).toHaveTextContent('1,00', { exact: false });
    await type('evaluation-systolic', '');
    expect(screen.getByTestId('shock-index-value')).toHaveTextContent('—', { exact: false });
  });

  it('shows a small card with the shock stages under the index, described for a screen reader (CA-03.18)', async () => {
    await renderScreen();
    const card = screen.getByTestId('shock-index-reference-open');
    expect(card.props.accessibilityRole).toBe('button');
    expect(card.props.accessibilityLabel).toBe(SHOCK_INDEX_REFERENCE_LABEL);
    expect(screen.getByText(EVALUATION_TEXTS.shockIndexReference)).toBeTruthy();
    expect(screen.getByText(EVALUATION_TEXTS.shockIndexReferenceTap)).toBeTruthy();
    const { width } = StyleSheet.flatten(
      screen.getByTestId('shock-index-reference').props.style,
    ) as {
      width: number;
    };
    expect(width).toBeLessThanOrEqual(120);
    expect(screen.queryByTestId('shock-index-reference-zoom')).toBeNull();
  });

  it('enlarges the picture full screen when the card is touched and closes it again (CA-03.18)', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByTestId('shock-index-reference-open'));
    const zoomed = screen.getByTestId('shock-index-reference-zoom');
    expect(zoomed.props.accessibilityRole).toBe('image');
    expect(zoomed.props.accessibilityLabel).toBe(SHOCK_INDEX_REFERENCE_LABEL);
    expect(screen.getByText(EVALUATION_TEXTS.shockIndexZoomScroll)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('shock-index-reference-close'));
    expect(screen.queryByTestId('shock-index-reference-zoom')).toBeNull();
  });

  it('opens the enlarged picture at the minimum size and lets it scroll when zoomed in', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByTestId('shock-index-reference-open'));
    const widthOf = (): number =>
      (
        StyleSheet.flatten(screen.getByTestId('shock-index-reference-zoom').props.style) as {
          width: number;
        }
      ).width;
    const start = widthOf();
    expect(start).toBe(zoomedImageWidth(Dimensions.get('window').width, 1));
    expect(screen.getByTestId('shock-index-reference-zoom-out')).toBeDisabled();
    expect(screen.getByTestId('shock-index-reference-scroll').props.horizontal).toBe(true);
  });

  it('zooms the enlarged picture in, out and back to fit the screen', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByTestId('shock-index-reference-open'));
    const widthOf = (): number =>
      (
        StyleSheet.flatten(screen.getByTestId('shock-index-reference-zoom').props.style) as {
          width: number;
        }
      ).width;
    const start = widthOf();
    await fireEvent.press(screen.getByTestId('shock-index-reference-zoom-in'));
    await fireEvent.press(screen.getByTestId('shock-index-reference-zoom-in'));
    expect(widthOf()).toBe(start * 3);
    await fireEvent.press(screen.getByTestId('shock-index-reference-zoom-out'));
    expect(widthOf()).toBe(start * 2);
    await fireEvent.press(screen.getByTestId('shock-index-reference-zoom-fit'));
    expect(widthOf()).toBe(start);
  });

  it('says it to the screen reader as a polite live region', async () => {
    await renderScreen();
    await type('evaluation-heart-rate', '110');
    await type('evaluation-systolic', '100');
    const badge = screen.getByTestId('shock-index');
    expect(badge.props.accessibilityLiveRegion).toBe('polite');
    expect(badge.props.accessibilityLabel).toBe('Índice de choque 1,10');
  });
});

describe('P-03 · typing', () => {
  it('lets only digits into the whole-number fields and the separator into the decimal ones', async () => {
    await renderScreen();
    await type('evaluation-bleeding-ml', '6a0 0');
    expect(screen.getByTestId('evaluation-bleeding-ml').props.value).toBe('600');
    await type('evaluation-temperature', '36,5 °C');
    expect(screen.getByTestId('evaluation-temperature').props.value).toBe('36,5');
  });

  it('chooses an option, changes it and clears an optional one by touching it again', async () => {
    await renderScreen();
    const skin = (value: string) => `evaluation-skin-color-${value}`;
    await fireEvent.press(screen.getByTestId(skin('PALE_SWEATY')));
    expect(checked(skin('PALE_SWEATY'))).toMatchObject({ checked: true });
    await fireEvent.press(screen.getByTestId(skin('CYANOTIC')));
    expect(checked(skin('PALE_SWEATY'))).toMatchObject({ checked: false });
    expect(checked(skin('CYANOTIC'))).toMatchObject({ checked: true });
    await fireEvent.press(screen.getByTestId(skin('CYANOTIC')));
    expect(checked(skin('CYANOTIC'))).toMatchObject({ checked: false });
  });

  it('keeps the bleeding time chosen when it is touched again (it is required)', async () => {
    await renderScreen();
    const time = 'evaluation-bleeding-time-LESS_THAN_2H';
    await fireEvent.press(screen.getByTestId(time));
    await fireEvent.press(screen.getByTestId(time));
    expect(checked(time)).toMatchObject({ checked: true });
  });
});

describe('P-03 · hemoglobin (CA-03.7)', () => {
  const under10 = 'hemoglobin-under-10';
  const notAvailable = 'hemoglobin-not-available';

  it('has two exclusive boxes and an exact value', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByTestId(under10));
    expect(checked(under10)).toMatchObject({ checked: true });
    await fireEvent.press(screen.getByTestId(notAvailable));
    expect(checked(under10)).toMatchObject({ checked: false });
    expect(checked(notAvailable)).toMatchObject({ checked: true });
    await fireEvent.press(screen.getByTestId(notAvailable));
    expect(checked(notAvailable)).toMatchObject({ checked: false });
  });

  it('checks «menor de 10» by itself with an exact value under 10 and blocks both boxes', async () => {
    await renderScreen();
    await type('evaluation-hemoglobin', '9,5');
    expect(checked(under10)).toMatchObject({ checked: true, disabled: true });
    expect(checked(notAvailable)).toMatchObject({ checked: false, disabled: true });
  });

  it('leaves both boxes unchecked with an exact value of 10 or more', async () => {
    await renderScreen();
    await type('evaluation-hemoglobin', '12');
    expect(checked(under10)).toMatchObject({ checked: false });
    expect(checked(notAvailable)).toMatchObject({ checked: false });
  });
});

describe('P-03 · the review', () => {
  it('sends the typed draft and the user to the service and goes on to P-04 when it passes', async () => {
    const props = await renderScreen();
    await typeRequired();
    await review();
    await waitFor(() => expect(props.onReviewed).toHaveBeenCalledTimes(1));
    expect(mockReview).toHaveBeenCalledTimes(1);
    const input = mockReview.mock.calls[0]![0];
    expect(input.attentionId).toBe('a-1');
    expect(input.userId).toBe('user-1');
    expect(input.draft).toMatchObject({
      bleedingMl: 600,
      bleedingTime: 'LESS_THAN_2H',
      systolic: 100,
      diastolic: 60,
      heartRate: 110,
      temperatureTenthsC: null,
    });
    expect(input.confirmations).toEqual({});
  });

  it('puts the message under each missing field and keeps P-03 (MSG-02, CA-03.3)', async () => {
    const message = 'Complete los campos obligatorios: Volumen de sangrado, FC.';
    mockReview.mockResolvedValue(
      invalid({ missing: ['bleedingMl', 'heartRate'], messages: [message] }),
    );
    const props = await renderScreen();
    await review();
    expect(await screen.findByText(message)).toBeTruthy();
    expectError('evaluation-bleeding-ml', EVALUATION_TEXTS.requiredField);
    expectError('evaluation-heart-rate', EVALUATION_TEXTS.requiredField);
    expect(props.onReviewed).not.toHaveBeenCalled();
  });

  it('says that the TAD must be below the TAS and marks both fields (MSG-05, CA-03.4)', async () => {
    const message = 'La presión diastólica debe ser menor que la sistólica. Revise los valores.';
    mockReview.mockResolvedValue(invalid({ crossError: true, messages: [message] }));
    const props = await renderScreen();
    await typeRequired();
    await type('evaluation-diastolic', '120');
    await review();
    expect(await screen.findByText(message)).toBeTruthy();
    expectError('evaluation-systolic', EVALUATION_TEXTS.crossField);
    expectError('evaluation-diastolic', EVALUATION_TEXTS.crossField);
    expect(props.onReviewed).not.toHaveBeenCalled();
  });

  it('shows the engine message for a value out of range and asks to confirm or correct (MSG-04)', async () => {
    const text =
      'El valor 1200 mL está fuera del rango esperado (0-3000). ¿Confirma que es correcto?';
    mockReview.mockResolvedValueOnce(
      invalid({ rangeWarnings: [{ field: 'bleedingMl', value: 1200, text }] }),
    );
    const props = await renderScreen();
    await typeRequired();
    await review();
    expect(await screen.findByText(text)).toBeTruthy();
    expect(screen.getByTestId('range-confirm')).toBeTruthy();
    expect(screen.getByTestId('range-correct')).toBeTruthy();
    expect(props.onReviewed).not.toHaveBeenCalled();
  });

  it('keeps the confirmation by field and goes on when the person confirms (CA-03.5)', async () => {
    mockReview.mockResolvedValueOnce(
      invalid({ rangeWarnings: [{ field: 'bleedingMl', value: 1200, text: 'fuera de rango' }] }),
    );
    const props = await renderScreen();
    await typeRequired();
    await review();
    await fireEvent.press(await screen.findByTestId('range-confirm'));
    await waitFor(() => expect(props.onReviewed).toHaveBeenCalledTimes(1));
    expect(mockReview).toHaveBeenCalledTimes(2);
    expect(mockReview.mock.calls[1]![0].confirmations).toEqual({ volumen_sangrado: 1200 });
  });

  it('takes the person back to the field with «Corregir» and keeps what was typed (CA-03.6)', async () => {
    mockReview.mockResolvedValueOnce(
      invalid({ rangeWarnings: [{ field: 'bleedingMl', value: 1200, text: 'fuera de rango' }] }),
    );
    const props = await renderScreen();
    await typeRequired();
    await type('evaluation-bleeding-ml', '1200');
    await review();
    await fireEvent.press(await screen.findByTestId('range-correct'));
    expect(screen.queryByTestId('range-warnings')).toBeNull();
    expect(screen.getByTestId('evaluation-bleeding-ml').props.value).toBe('1200');
    expect(props.onReviewed).not.toHaveBeenCalled();
  });

  it('asks again for the confirmation when the value changes after the warning', async () => {
    mockReview.mockResolvedValue(
      invalid({ rangeWarnings: [{ field: 'bleedingMl', value: 1200, text: 'fuera de rango' }] }),
    );
    await renderScreen();
    await typeRequired();
    await review();
    await screen.findByTestId('range-warnings');
    await type('evaluation-bleeding-ml', '1500');
    expect(screen.queryByTestId('range-warnings')).toBeNull();
  });

  it('shows a ceiling under its field (D3-12)', async () => {
    mockReview.mockResolvedValue(
      invalid({ ceilings: [{ field: 'heartRate', limit: 'max', bound: 300, unit: 'lpm' }] }),
    );
    const props = await renderScreen();
    await typeRequired();
    await type('evaluation-heart-rate', '999');
    await review();
    expect(await screen.findByText('El valor de FC no puede ser mayor que 300 lpm.')).toBeTruthy();
    expect(props.onReviewed).not.toHaveBeenCalled();
  });

  it('blocks a text that is not a number before calling the rules', async () => {
    await renderScreen();
    await typeRequired();
    await type('evaluation-temperature', '36,55');
    await review();
    expect(
      await screen.findByText('Escriba temperatura como número con un decimal como máximo.'),
    ).toBeTruthy();
    expect(mockReview).not.toHaveBeenCalled();
  });

  it('reviews once with a double tap', async () => {
    let finish: (result: ReviewResult) => void = () => undefined;
    mockReview.mockImplementation(() => new Promise<ReviewResult>((resolve) => (finish = resolve)));
    await renderScreen();
    await typeRequired();
    await review();
    await review();
    expect(mockReview).toHaveBeenCalledTimes(1);
    await act(async () => finish({ ok: true, shockIndex: 1.1 }));
  });

  it('shows «Reintentar» when the review fails and reviews again with it', async () => {
    mockReview.mockRejectedValueOnce(new Error('boom'));
    await renderScreen();
    await typeRequired();
    await review();
    expect(await screen.findByText(EVALUATION_TEXTS.reviewError)).toBeTruthy();
    await fireEvent.press(screen.getByText('Reintentar'));
    await waitFor(() => expect(mockReview).toHaveBeenCalledTimes(2));
  });

  it('says the attention is closed when the service answers so', async () => {
    mockReview.mockResolvedValue({ ok: false, kind: 'attention', error: 'ATENCION_CERRADA' });
    await renderScreen();
    await typeRequired();
    await review();
    expect(await screen.findByText(EVALUATION_TEXTS.closed)).toBeTruthy();
  });
});

describe('P-03 · informative notices of the engine (MSG-06)', () => {
  it('shows the notice without blocking the review', async () => {
    const text = 'La estimación visual suele subestimar el volumen de sangrado.';
    mockShow.mockReturnValue({ ok: true, notices: [{ id: 'MSG-06', text }] });
    const props = await renderScreen();
    expect(screen.getByText(text)).toBeTruthy();
    await typeRequired();
    await review();
    await waitFor(() => expect(props.onReviewed).toHaveBeenCalledTimes(1));
  });
});

describe('P-03 · rules unavailable and closed attention', () => {
  it('says the rules are not available and disables the review (RK-02)', async () => {
    mockShow.mockReturnValue({ ok: false, kind: 'unavailable' });
    await renderScreen();
    expect(screen.getByTestId('rules-unavailable')).toBeTruthy();
    expect(checked('evaluation-review')).toMatchObject({ disabled: true });
  });

  it('is read-only on a closed attention and offers no review', async () => {
    await renderScreen({ closed: true });
    expect(screen.getByTestId('evaluation-read-only')).toBeTruthy();
    expect(screen.queryByTestId('evaluation-review')).toBeNull();
    expect(screen.getByTestId('evaluation-bleeding-ml').props.editable).toBe(false);
  });
});

describe('P-03 · «Volver»', () => {
  it('asks the route to leave without reviewing', async () => {
    const props = await renderScreen();
    await fireEvent.press(screen.getByTestId('evaluation-cancel'));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(mockReview).not.toHaveBeenCalled();
  });
});

describe('P-03 · keyboard lift', () => {
  it('pushes the view up by the keyboard height and resets to 0 on hide', async () => {
    const listeners = new Map<string, (event: KeyboardEvent) => void>();
    const spy = jest.spyOn(Keyboard, 'addListener').mockImplementation(((
      name: string,
      listener: (event: KeyboardEvent) => void,
    ) => {
      listeners.set(name, listener);
      return { remove: jest.fn() };
    }) as unknown as typeof Keyboard.addListener);

    try {
      await renderScreen();
      const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
      const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

      expect(StyleSheet.flatten(screen.getByTestId('evaluation-screen').props.style)).toMatchObject(
        { paddingBottom: 0 },
      );

      await act(async () => {
        listeners.get(showEvent)?.({ endCoordinates: { height: 312 } } as KeyboardEvent);
      });
      expect(StyleSheet.flatten(screen.getByTestId('evaluation-screen').props.style)).toMatchObject(
        { paddingBottom: 312 },
      );

      await act(async () => {
        listeners.get(hideEvent)?.({ endCoordinates: { height: 0 } } as KeyboardEvent);
      });
      expect(StyleSheet.flatten(screen.getByTestId('evaluation-screen').props.style)).toMatchObject(
        { paddingBottom: 0 },
      );
    } finally {
      spy.mockRestore();
    }
  });
});

describe('zoomedImageWidth', () => {
  it('opens fitted to the screen at level 1, grows by one screen width per level and stops at the cap', () => {
    expect(zoomedImageWidth(390)).toBe(390);
    expect(zoomedImageWidth(390, 3)).toBe(1170);
    expect(zoomedImageWidth(390, 5)).toBe(1950);
    expect(zoomedImageWidth(800, 5)).toBe(2400);
  });
});
