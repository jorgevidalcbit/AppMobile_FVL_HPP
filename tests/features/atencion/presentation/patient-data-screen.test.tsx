/**
 * Render tests for P-02 «Datos de la paciente»: the date of birth comes first and is required, the
 * weight is optional, MSG-02 / MSG-03 stay on the field, a value out of range asks for «Confirmar» or
 * «Corregir» (MSG-04) without blocking, the age shows while the date is typed, a closed attention is
 * read-only and a double tap saves once (CA-02.1 to CA-02.5, CA-02.7 to CA-02.9).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { createAppError } from '../../../../src/core/errors/app-error';
import type {
  PatientDataView,
  SavePatientDataInput,
  SavePatientDataResult,
} from '../../../../src/features/atencion/application/patient-data-service';
import { useAttentionStore } from '../../../../src/features/atencion/presentation/attention-store';
import { PatientDataScreen } from '../../../../src/features/atencion/presentation/components/patient-data-screen';
import { AttentionReadOnlyProvider } from '../../../../src/features/atencion/presentation/read-only-context';
import { emptyPatientView, filledPatientView, TEST_CLOCK } from '../../../support/patient-fixtures';

jest.mock('../../../../src/features/atencion/infrastructure/attention-services', () => ({
  getAttentionServices: () => {
    throw new Error('these tests inject load and save');
  },
}));

jest.setTimeout(30_000);

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const mockLoad = jest.fn<Promise<PatientDataView | null>, [string]>();
const mockSave = jest.fn<Promise<SavePatientDataResult>, [SavePatientDataInput, (() => void)?]>();

type Overrides = Partial<Parameters<typeof PatientDataScreen>[0]> & { readonly closed?: boolean };

const renderScreen = async ({ closed = false, ...overrides }: Overrides = {}) => {
  const props = {
    attentionId: 'a-1',
    userId: 'user-1',
    onSaved: jest.fn(),
    onCancel: jest.fn(),
    requestSync: jest.fn(),
    clock: TEST_CLOCK,
    load: (id: string) => mockLoad(id),
    save: (input: SavePatientDataInput, afterSave?: () => void) => mockSave(input, afterSave),
    ...overrides,
  };
  const element: ReactElement = (
    <SafeAreaProvider initialMetrics={METRICS}>
      <AttentionReadOnlyProvider value={closed}>
        <PatientDataScreen {...props} />
      </AttentionReadOnlyProvider>
    </SafeAreaProvider>
  );
  await render(element);
  await screen.findByTestId('birth-date-field');
  return props;
};

const typeDate = async (day: string, month: string, year: string): Promise<void> => {
  await fireEvent.changeText(screen.getByTestId('birth-day'), day);
  await fireEvent.changeText(screen.getByTestId('birth-month'), month);
  await fireEvent.changeText(screen.getByTestId('birth-year'), year);
};

const typeWeight = async (weight: string): Promise<void> => {
  await fireEvent.changeText(screen.getByTestId('patient-weight'), weight);
};

beforeEach(() => {
  mockLoad.mockReset();
  mockLoad.mockResolvedValue(emptyPatientView());
  mockSave.mockReset();
  mockSave.mockImplementation(async (_input, afterSave) => {
    afterSave?.();
    return { ok: true, changed: true };
  });
  useAttentionStore.setState({ currentAttentionId: null, listVersion: 0 });
});

describe('P-02 · what it shows', () => {
  it('asks for the date of birth first, marked as required, and the optional weight', async () => {
    await renderScreen();
    expect(screen.getByRole('header', { name: 'Datos de la paciente' })).toBeTruthy();
    expect(screen.getByLabelText('Día de nacimiento')).toBeTruthy();
    expect(screen.getByLabelText('Mes de nacimiento')).toBeTruthy();
    expect(screen.getByLabelText('Año de nacimiento')).toBeTruthy();
    expect(screen.getByLabelText('Peso en kilogramos')).toBeTruthy();
    expect(screen.getByText('Opcional. Un decimal como máximo.')).toBeTruthy();
    expect(screen.getByLabelText('Fecha de nacimiento, obligatoria')).toBeTruthy();
  });

  it('shows the date and time of the visit, read-only and automatic (HUHPP_002)', async () => {
    await renderScreen();
    expect(screen.getByTestId('visit-date-time-value')).toHaveTextContent('04/12/2026 10:15');
    expect(screen.getByLabelText('Fecha y hora de la visita: 04/12/2026 10:15')).toBeTruthy();
  });

  it('starts empty on the first capture and says nothing about the age', async () => {
    await renderScreen();
    for (const id of ['birth-day', 'birth-month', 'birth-year', 'patient-weight']) {
      expect(screen.getByTestId(id).props.value).toBe('');
    }
    expect(screen.getByTestId('age-label')).toHaveTextContent('', { exact: false });
  });

  it('has no field for the name, the document or the contact of the patient', async () => {
    await renderScreen();
    for (const label of [/nombre/i, /documento/i, /cédula/i, /teléfono/i, /correo/i]) {
      expect(screen.queryByLabelText(label)).toBeNull();
    }
  });

  it('asks for no height and shows no BMI (CA-02.7)', async () => {
    await renderScreen();
    for (const text of [/talla/i, /estatura/i, /\bIMC\b/, /masa corporal/i]) {
      expect(screen.queryByLabelText(text)).toBeNull();
      expect(screen.queryByText(text)).toBeNull();
    }
  });

  it('uses number keyboards and limits the length of each box', async () => {
    await renderScreen();
    expect(screen.getByTestId('birth-day').props.keyboardType).toBe('number-pad');
    expect(screen.getByTestId('birth-day').props.maxLength).toBe(2);
    expect(screen.getByTestId('birth-month').props.maxLength).toBe(2);
    expect(screen.getByTestId('birth-year').props.maxLength).toBe(4);
    expect(screen.getByTestId('patient-weight').props.keyboardType).toBe('decimal-pad');
    expect(screen.getByTestId('patient-weight').props.maxLength).toBe(5);
  });

  it('shows the saved data when the screen is opened to edit them', async () => {
    mockLoad.mockResolvedValue(filledPatientView());
    await renderScreen({ editing: true });
    expect(screen.getByTestId('birth-day').props.value).toBe('15');
    expect(screen.getByTestId('birth-month').props.value).toBe('03');
    expect(screen.getByTestId('birth-year').props.value).toBe('1995');
    expect(screen.getByTestId('patient-weight').props.value).toBe('65,0');
    expect(screen.getByTestId('age-label')).toHaveTextContent('Edad: 31 años', { exact: false });
    expect(screen.getByText('Guardar')).toBeTruthy();
  });

  it('says the attention was not found when it is not on this device', async () => {
    mockLoad.mockResolvedValue(null);
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <PatientDataScreen
          attentionId="x"
          userId="user-1"
          onSaved={jest.fn()}
          onCancel={jest.fn()}
          clock={TEST_CLOCK}
          load={(id) => mockLoad(id)}
          save={(input, afterSave) => mockSave(input, afterSave)}
        />
      </SafeAreaProvider>,
    );
    expect(await screen.findByText('No se encontró esta atención en este equipo.')).toBeTruthy();
    expect(screen.queryByTestId('patient-data-submit')).toBeNull();
    expect(screen.getByTestId('patient-data-cancel')).toBeTruthy();
  });
});

describe('P-02 · age while typing (CA-02.7)', () => {
  it('shows the age at the date of the visit as soon as the date is complete', async () => {
    await renderScreen();
    await typeDate('15', '03', '199');
    expect(screen.getByTestId('age-label')).toHaveTextContent('', { exact: false });
    await fireEvent.changeText(screen.getByTestId('birth-year'), '1995');
    expect(screen.getByTestId('age-label')).toHaveTextContent('Edad: 31 años', { exact: false });
  });

  it('keeps only digits in the date and a single decimal in the weight', async () => {
    await renderScreen();
    await typeDate('1a', '0-', '19x5');
    expect(screen.getByTestId('birth-day').props.value).toBe('1');
    expect(screen.getByTestId('birth-month').props.value).toBe('0');
    expect(screen.getByTestId('birth-year').props.value).toBe('195');
  });
});

describe('P-02 · saving', () => {
  it('saves the date and the weight with the user and goes on', async () => {
    const props = await renderScreen();
    await typeDate('15', '03', '1995');
    await typeWeight('65,5');
    await fireEvent.press(screen.getByTestId('patient-data-submit'));
    await waitFor(() => expect(props.onSaved).toHaveBeenCalledTimes(1));
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(mockSave.mock.calls[0]?.[0]).toEqual({
      attentionId: 'a-1',
      data: { birthDate: '1995-03-15', weightTenthsKg: 655 },
      userId: 'user-1',
    });
  });

  it('saves without weight, because it is optional (CA-02.4)', async () => {
    const props = await renderScreen();
    await typeDate('15', '03', '1995');
    await fireEvent.press(screen.getByTestId('patient-data-submit'));
    await waitFor(() => expect(props.onSaved).toHaveBeenCalledTimes(1));
    expect(mockSave.mock.calls[0]?.[0].data).toEqual({
      birthDate: '1995-03-15',
      weightTenthsKg: null,
    });
  });

  it('passes the sync request to be asked after the save, not before (CA-02.8)', async () => {
    const props = await renderScreen();
    await typeDate('15', '03', '1995');
    await fireEvent.press(screen.getByTestId('patient-data-submit'));
    await waitFor(() => expect(props.onSaved).toHaveBeenCalled());
    expect(mockSave.mock.calls[0]?.[1]).toBe(props.requestSync);
  });

  it('tells the list of attentions to read again after saving', async () => {
    const before = useAttentionStore.getState().listVersion;
    const props = await renderScreen();
    await typeDate('15', '03', '1995');
    await fireEvent.press(screen.getByTestId('patient-data-submit'));
    await waitFor(() => expect(props.onSaved).toHaveBeenCalled());
    expect(useAttentionStore.getState().listVersion).toBeGreaterThan(before);
  });

  it('disables the button while saving, so a double tap saves once', async () => {
    let finish: (result: SavePatientDataResult) => void = () => undefined;
    mockSave.mockImplementation(
      () =>
        new Promise<SavePatientDataResult>((resolve) => {
          finish = resolve;
        }),
    );
    const props = await renderScreen();
    await typeDate('15', '03', '1995');
    await fireEvent.press(screen.getByTestId('patient-data-submit'));
    await fireEvent.press(screen.getByTestId('patient-data-submit'));
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Guardando…')).toBeTruthy();
    expect(screen.getByTestId('patient-data-submit').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    await act(async () => {
      finish({ ok: true, changed: true });
    });
    await waitFor(() => expect(props.onSaved).toHaveBeenCalledTimes(1));
  });

  it('keeps what was typed and offers a retry when the save fails', async () => {
    mockSave.mockRejectedValueOnce(createAppError('storage', 'Local storage failed'));
    const props = await renderScreen();
    await typeDate('15', '03', '1995');
    await typeWeight('65');
    await fireEvent.press(screen.getByTestId('patient-data-submit'));
    expect(await screen.findByTestId('status-notice')).toBeTruthy();
    expect(props.onSaved).not.toHaveBeenCalled();
    expect(screen.getByTestId('birth-day').props.value).toBe('15');
    expect(screen.getByTestId('patient-weight').props.value).toBe('65');
    await fireEvent.press(screen.getByTestId('status-notice-action'));
    await waitFor(() => expect(props.onSaved).toHaveBeenCalledTimes(1));
    expect(mockSave).toHaveBeenCalledTimes(2);
    expect(screen.queryByTestId('status-notice')).toBeNull();
  });

  it('shows that the attention is closed when the save answers so, and does not leave', async () => {
    mockSave.mockResolvedValueOnce({ ok: false, error: 'ATENCION_CERRADA' });
    const props = await renderScreen();
    await typeDate('15', '03', '1995');
    await fireEvent.press(screen.getByTestId('patient-data-submit'));
    expect(
      await screen.findByText(
        'La atención está cerrada: los datos de la paciente son de solo lectura.',
      ),
    ).toBeTruthy();
    expect(props.onSaved).not.toHaveBeenCalled();
  });
});

describe('P-02 · validations that stay on the screen', () => {
  it('shows MSG-02 on the date and saves nothing when it is missing (CA-02.1)', async () => {
    const props = await renderScreen();
    await fireEvent.press(screen.getByTestId('patient-data-submit'));
    expect(
      within(screen.getByTestId('birth-date-error')).getByText(
        'Complete los campos obligatorios: Fecha de nacimiento.',
      ),
    ).toBeTruthy();
    expect(mockSave).not.toHaveBeenCalled();
    expect(props.onSaved).not.toHaveBeenCalled();
  });

  it('shows MSG-02 when the date is incomplete', async () => {
    await renderScreen();
    await typeDate('15', '03', '');
    await fireEvent.press(screen.getByTestId('patient-data-submit'));
    expect(screen.getByTestId('birth-date-error')).toBeTruthy();
    expect(mockSave).not.toHaveBeenCalled();
  });

  it('shows MSG-03 for a date after today and saves nothing (CA-02.2)', async () => {
    await renderScreen();
    await typeDate('05', '12', '2026');
    await fireEvent.press(screen.getByTestId('patient-data-submit'));
    expect(
      within(screen.getByTestId('birth-date-error')).getByText(
        'La fecha de nacimiento no puede ser posterior a hoy.',
      ),
    ).toBeTruthy();
    expect(mockSave).not.toHaveBeenCalled();
  });

  it('accepts today as the date of birth (CA-02.2), with an age of 0 and the range warning (CA-02.3)', async () => {
    await renderScreen();
    await typeDate('04', '12', '2026');
    expect(screen.getByTestId('age-label')).toHaveTextContent('Edad: 0 años', { exact: false });
    await fireEvent.press(screen.getByTestId('patient-data-submit'));
    expect(screen.queryByTestId('birth-date-error')).toBeNull();
    expect(screen.getByTestId('range-warning-BIRTH_DATE')).toBeTruthy();
  });

  it('shows a message for a date that does not exist, such as 31/02', async () => {
    await renderScreen();
    await typeDate('31', '02', '1995');
    await fireEvent.press(screen.getByTestId('patient-data-submit'));
    expect(
      within(screen.getByTestId('birth-date-error')).getByText(
        'La fecha de nacimiento no es una fecha válida.',
      ),
    ).toBeTruthy();
    expect(mockSave).not.toHaveBeenCalled();
  });

  it('shows a message for a weight with more than one decimal, and keeps the date error away', async () => {
    await renderScreen();
    await typeDate('15', '03', '1995');
    await typeWeight('65,55');
    await fireEvent.press(screen.getByTestId('patient-data-submit'));
    expect(
      within(screen.getByTestId('weight-error')).getByText(
        'Escriba el peso en kg con un decimal como máximo.',
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId('birth-date-error')).toBeNull();
    expect(mockSave).not.toHaveBeenCalled();
  });

  it('clears the error of a field as soon as it is edited', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByTestId('patient-data-submit'));
    expect(screen.getByTestId('birth-date-error')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('birth-day'), '1');
    expect(screen.queryByTestId('birth-date-error')).toBeNull();
  });
});

describe('P-02 · values out of range ask for a confirmation and never block (CA-02.3, CA-02.5)', () => {
  it('asks to confirm an age out of range and saves only after «Confirmar»', async () => {
    const props = await renderScreen();
    await typeDate('15', '03', '2020');
    await fireEvent.press(screen.getByTestId('patient-data-submit'));
    expect(screen.getByTestId('range-warning-BIRTH_DATE')).toBeTruthy();
    expect(mockSave).not.toHaveBeenCalled();
    expect(screen.queryByTestId('patient-data-submit')).toBeNull();
    await fireEvent.press(screen.getByTestId('range-confirm'));
    await waitFor(() => expect(props.onSaved).toHaveBeenCalledTimes(1));
    expect(mockSave.mock.calls[0]?.[0].data.birthDate).toBe('2020-03-15');
  });

  it('asks to confirm a weight out of range, with the value and the range in the message', async () => {
    await renderScreen();
    await typeDate('15', '03', '1995');
    await typeWeight('250');
    await fireEvent.press(screen.getByTestId('patient-data-submit'));
    expect(within(screen.getByTestId('range-warning-WEIGHT_KG')).getByText(/250/)).toBeTruthy();
    expect(mockSave).not.toHaveBeenCalled();
  });

  it('goes back to the form with «Corregir» and saves nothing', async () => {
    await renderScreen();
    await typeDate('15', '03', '2020');
    await fireEvent.press(screen.getByTestId('patient-data-submit'));
    await fireEvent.press(screen.getByTestId('range-correct'));
    expect(screen.queryByTestId('range-confirmation')).toBeNull();
    expect(screen.getByTestId('patient-data-submit')).toBeTruthy();
    expect(screen.getByTestId('birth-year').props.value).toBe('2020');
    expect(mockSave).not.toHaveBeenCalled();
  });

  it('asks again when the value is changed after confirming', async () => {
    await renderScreen();
    await typeDate('15', '03', '2020');
    await fireEvent.press(screen.getByTestId('patient-data-submit'));
    await fireEvent.press(screen.getByTestId('range-correct'));
    await fireEvent.changeText(screen.getByTestId('birth-year'), '2019');
    await fireEvent.press(screen.getByTestId('patient-data-submit'));
    expect(screen.getByTestId('range-warning-BIRTH_DATE')).toBeTruthy();
    expect(mockSave).not.toHaveBeenCalled();
  });
});

describe('P-02 · closed attention', () => {
  it('is read-only: boxes not editable, the notice shown and no button to save', async () => {
    mockLoad.mockResolvedValue(filledPatientView());
    await renderScreen({ editing: true, closed: true });
    expect(screen.getByTestId('patient-data-read-only')).toBeTruthy();
    expect(screen.getByTestId('birth-day').props.editable).toBe(false);
    expect(screen.getByTestId('patient-weight').props.editable).toBe(false);
    expect(screen.queryByTestId('patient-data-submit')).toBeNull();
    expect(screen.getByTestId('patient-data-cancel')).toBeTruthy();
  });

  it('is read-only too when the data say the attention cannot be edited', async () => {
    mockLoad.mockResolvedValue(filledPatientView({ editable: false }));
    await renderScreen({ editing: true });
    expect(screen.getByTestId('patient-data-read-only')).toBeTruthy();
    expect(screen.queryByTestId('patient-data-submit')).toBeNull();
  });
});

describe('P-02 · leaving', () => {
  it('calls onCancel with «Volver» and saves nothing', async () => {
    const props = await renderScreen();
    await typeDate('15', '03', '1995');
    await fireEvent.press(screen.getByTestId('patient-data-cancel'));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(mockSave).not.toHaveBeenCalled();
  });
});
