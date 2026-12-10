/**
 * Render tests for the provisional summary of an attention: the level, which cannot be changed, the
 * basic data of the patient with the action to edit them, and the actions of the care lane for that
 * level, and the clinical evaluation (HU-03): the action to start it while there is none and the last
 * confirmed one afterwards, and the result of the diagnosis (HU-04): its line with the criterion,
 * «Ver resultado», and the closed attention that says it does not meet the definition (CA-01.3,
 * CA-01.4, CA-01.6, CA-02.6, CA-02.7, CA-03.12, CA-04.x, R-NAV-01).
 *
 * @author Jorge Vidal Orozco
 * @version 1.3.0
 */

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { HeaderFacts } from '../../../../src/features/atencion/application/header-facts';
import type { LoadDiagnosisResult } from '../../../../src/features/atencion/application/clinical-flow-service';
import type { PatientDataView } from '../../../../src/features/atencion/application/patient-data-service';
import { AttentionSummaryScreen } from '../../../../src/features/atencion/presentation/components/attention-summary-screen';
import {
  closedAttention,
  HEADER_ATTENTION_ID,
  openAttention,
  startEvent,
} from '../../../support/header-fixtures';
import {
  confirmedByB,
  confirmedDiagnosis,
  notMetDiagnosis,
  viewOf,
} from '../../../support/diagnosis-views';
import { completeDraft, measurementFor } from '../../../support/measurement-fixtures';
import { emptyPatientView, filledPatientView } from '../../../support/patient-fixtures';

const mockLoad = jest.fn<Promise<HeaderFacts | null>, [string]>();
const mockPatient = jest.fn<Promise<PatientDataView | null>, [string]>();
const mockDiagnosis = jest.fn<Promise<LoadDiagnosisResult>, [string, string]>();

jest.mock('../../../../src/features/atencion/infrastructure/attention-services', () => ({
  getAttentionServices: () => ({
    loadHeaderFacts: (id: string) => mockLoad(id),
    loadPatientData: (id: string) => mockPatient(id),
    loadDiagnosis: (id: string, userId: string) => mockDiagnosis(id, userId),
  }),
}));

jest.setTimeout(20_000);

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

const ACTION_IDS = [
  'severity-aids',
  'arterial-gases',
  'tamponade-test',
  'surgical-control',
  'massive-transfusion-package',
] as const;

const shown = (): string[] =>
  ACTION_IDS.filter((id) => screen.queryByTestId(`lane-action-${id}`) !== null);

beforeEach(() => {
  mockLoad.mockReset();
  mockPatient.mockReset();
  mockPatient.mockResolvedValue(filledPatientView());
  mockDiagnosis.mockReset();
  mockDiagnosis.mockResolvedValue(viewOf(null));
});

describe('AttentionSummaryScreen', () => {
  it('shows the level of a low complexity attention and only the lane of low (CA-01.3)', async () => {
    mockLoad.mockResolvedValue(facts('LOW'));
    await render(<AttentionSummaryScreen attentionId={HEADER_ATTENTION_ID} onBack={jest.fn()} />);
    expect(await screen.findByText('Hospital de baja complejidad')).toBeTruthy();
    expect(shown()).toEqual(['severity-aids']);
    for (const hidden of [
      'Prueba de taponamiento',
      'Control quirúrgico',
      'Paquete de transfusión masiva',
      'Gases arteriales',
    ]) {
      expect(screen.queryByText(hidden)).toBeNull();
    }
  });

  it('shows the level of a medium or high complexity attention and the gases as an aid (CA-01.4)', async () => {
    mockLoad.mockResolvedValue(facts('MEDIUM_HIGH'));
    await render(<AttentionSummaryScreen attentionId={HEADER_ATTENTION_ID} onBack={jest.fn()} />);
    expect(await screen.findByText('Hospital de mediana / alta complejidad')).toBeTruthy();
    expect(shown()).toEqual([...ACTION_IDS]);
    expect(screen.getByText('Gases arteriales')).toBeTruthy();
  });

  it('shows the actions as a list that is enabled with the HPP confirmation, not as buttons', async () => {
    mockLoad.mockResolvedValue(facts('MEDIUM_HIGH'));
    await render(<AttentionSummaryScreen attentionId={HEADER_ATTENTION_ID} onBack={jest.fn()} />);
    await screen.findByText('Hospital de mediana / alta complejidad');
    expect(screen.getByText('Acciones disponibles al confirmar la HPP')).toBeTruthy();
    expect(screen.getByTestId('lane-action-arterial-gases').props.accessibilityRole).not.toBe(
      'button',
    );
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('has nothing to change the level (CA-01.6)', async () => {
    mockLoad.mockResolvedValue(facts('LOW'));
    await render(<AttentionSummaryScreen attentionId={HEADER_ATTENTION_ID} onBack={jest.fn()} />);
    await screen.findByText('Hospital de baja complejidad');
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.queryByTestId('level-low')).toBeNull();
  });

  it('reads the attention that it is given', async () => {
    mockLoad.mockResolvedValue(facts('LOW'));
    await render(<AttentionSummaryScreen attentionId={HEADER_ATTENTION_ID} onBack={jest.fn()} />);
    await waitFor(() => expect(mockLoad).toHaveBeenCalledWith(HEADER_ATTENTION_ID));
  });

  it('says it is loading, then that it was not found, when the attention is not on this device', async () => {
    // La lectura queda en el aire hasta que la prueba la suelta: render espera a que todo se asiente.
    let release: (facts: null) => void = () => undefined;
    mockLoad.mockReturnValue(
      new Promise<null>((resolve) => {
        release = resolve;
      }),
    );
    await render(<AttentionSummaryScreen attentionId="x" onBack={jest.fn()} />);
    expect(screen.getByText('Cargando la atención…')).toBeTruthy();
    await act(async () => {
      release(null);
    });
    expect(await screen.findByText('No se encontró esta atención en este equipo.')).toBeTruthy();
    expect(shown()).toEqual([]);
  });

  it('says the same when the database cannot be read', async () => {
    mockLoad.mockRejectedValue(new Error('no abre'));
    await render(<AttentionSummaryScreen attentionId="x" onBack={jest.fn()} />);
    expect(await screen.findByText('No se encontró esta atención en este equipo.')).toBeTruthy();
  });

  it('goes back to the home screen', async () => {
    mockLoad.mockResolvedValue(facts('LOW'));
    const onBack = jest.fn();
    await render(<AttentionSummaryScreen attentionId={HEADER_ATTENTION_ID} onBack={onBack} />);
    await screen.findByText('Hospital de baja complejidad');
    await fireEvent.press(screen.getByTestId('attention-summary-back'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('has the back button in the not-found state too', async () => {
    mockLoad.mockResolvedValue(null);
    const onBack = jest.fn();
    await render(<AttentionSummaryScreen attentionId="x" onBack={onBack} />);
    await fireEvent.press(await screen.findByTestId('attention-summary-back'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('says the database cannot be read when the patient data fail, as it does for the header', async () => {
    mockLoad.mockResolvedValue(facts('LOW'));
    mockPatient.mockRejectedValue(new Error('no abre'));
    await render(<AttentionSummaryScreen attentionId={HEADER_ATTENTION_ID} onBack={jest.fn()} />);
    expect(await screen.findByText('No se encontró esta atención en este equipo.')).toBeTruthy();
  });
});

describe('AttentionSummaryScreen · data of the patient (HU-02)', () => {
  it('shows the date of birth, the age at the visit and the weight (CA-02.7)', async () => {
    mockLoad.mockResolvedValue(facts('LOW'));
    await render(<AttentionSummaryScreen attentionId={HEADER_ATTENTION_ID} onBack={jest.fn()} />);
    expect(await screen.findByTestId('summary-birth-date')).toHaveTextContent(
      'Fecha de nacimiento: 15/03/1995',
      { exact: false },
    );
    expect(screen.getByTestId('summary-age')).toHaveTextContent('Edad: 31 años', { exact: false });
    expect(screen.getByTestId('summary-weight')).toHaveTextContent('Peso: 65,0 kg', {
      exact: false,
    });
  });

  it('says the weight was not registered when it was left empty', async () => {
    mockLoad.mockResolvedValue(facts('LOW'));
    mockPatient.mockResolvedValue(
      filledPatientView({ data: { birthDate: '1995-03-15', weightTenthsKg: null } }),
    );
    await render(<AttentionSummaryScreen attentionId={HEADER_ATTENTION_ID} onBack={jest.fn()} />);
    expect(await screen.findByTestId('summary-weight')).toHaveTextContent('Peso: No registrado', {
      exact: false,
    });
  });

  it('offers to edit the data and calls the handler (CA-02.6)', async () => {
    mockLoad.mockResolvedValue(facts('LOW'));
    const onEdit = jest.fn();
    await render(
      <AttentionSummaryScreen
        attentionId={HEADER_ATTENTION_ID}
        onBack={jest.fn()}
        onEditPatientData={onEdit}
      />,
    );
    await fireEvent.press(await screen.findByTestId('attention-summary-edit-patient'));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it('does not offer to edit when the attention is closed', async () => {
    mockLoad.mockResolvedValue(facts('LOW', true));
    mockPatient.mockResolvedValue(filledPatientView({ editable: false }));
    await render(
      <AttentionSummaryScreen
        attentionId={HEADER_ATTENTION_ID}
        onBack={jest.fn()}
        onEditPatientData={jest.fn()}
      />,
    );
    await screen.findByTestId('summary-birth-date');
    expect(screen.queryByTestId('attention-summary-edit-patient')).toBeNull();
  });

  it('sends an open attention without a date of birth to P-02 (R-NAV-01)', async () => {
    mockLoad.mockResolvedValue(facts('LOW'));
    mockPatient.mockResolvedValue(emptyPatientView());
    const onNeeds = jest.fn();
    await render(
      <AttentionSummaryScreen
        attentionId={HEADER_ATTENTION_ID}
        onBack={jest.fn()}
        onNeedsPatientData={onNeeds}
      />,
    );
    await waitFor(() => expect(onNeeds).toHaveBeenCalled());
  });

  it('does not send a closed attention to P-02 even if it has no date of birth', async () => {
    mockLoad.mockResolvedValue(facts('LOW', true));
    mockPatient.mockResolvedValue(emptyPatientView({ editable: false }));
    const onNeeds = jest.fn();
    await render(
      <AttentionSummaryScreen
        attentionId={HEADER_ATTENTION_ID}
        onBack={jest.fn()}
        onNeedsPatientData={onNeeds}
      />,
    );
    await screen.findByTestId('summary-birth-date');
    expect(onNeeds).not.toHaveBeenCalled();
  });

  it('does not send an attention that already has its date of birth', async () => {
    mockLoad.mockResolvedValue(facts('LOW'));
    const onNeeds = jest.fn();
    await render(
      <AttentionSummaryScreen
        attentionId={HEADER_ATTENTION_ID}
        onBack={jest.fn()}
        onNeedsPatientData={onNeeds}
      />,
    );
    await screen.findByTestId('summary-birth-date');
    expect(onNeeds).not.toHaveBeenCalled();
  });

  it('reads again when the refresh key changes, so it shows what P-02 just saved', async () => {
    mockLoad.mockResolvedValue(facts('LOW'));
    const view = await render(
      <AttentionSummaryScreen
        attentionId={HEADER_ATTENTION_ID}
        onBack={jest.fn()}
        refreshKey="1"
      />,
    );
    await screen.findByTestId('summary-weight');
    mockPatient.mockResolvedValue(
      filledPatientView({ data: { birthDate: '1995-03-15', weightTenthsKg: 702 } }),
    );
    await view.rerender(
      <AttentionSummaryScreen
        attentionId={HEADER_ATTENTION_ID}
        onBack={jest.fn()}
        refreshKey="2"
      />,
    );
    await waitFor(() =>
      expect(screen.getByTestId('summary-weight')).toHaveTextContent('Peso: 70,2 kg', {
        exact: false,
      }),
    );
  });
});

describe('AttentionSummaryScreen · clinical evaluation (HU-03)', () => {
  const withEvaluations = (count = 1, ic: number | null = 1.1): HeaderFacts => ({
    ...facts('LOW'),
    measurements: Array.from({ length: count }, (_unused, index) => ({
      event: measurementFor({
        seq: index + 1,
        draft: completeDraft({ bleedingMl: 600 + index * 100 }),
      }),
      ic,
    })),
  });

  const renderSummary = async (onStartEvaluation = jest.fn()) => {
    await render(
      <AttentionSummaryScreen
        attentionId={HEADER_ATTENTION_ID}
        onBack={jest.fn()}
        onStartEvaluation={onStartEvaluation}
      />,
    );
    return onStartEvaluation;
  };

  it('offers the clinical evaluation while there is none and calls the handler', async () => {
    mockLoad.mockResolvedValue(facts('LOW'));
    const onStart = await renderSummary();
    expect(await screen.findByTestId('summary-evaluation-pending')).toHaveTextContent(
      'Aún no se registra una evaluación clínica.',
      { exact: false },
    );
    await fireEvent.press(screen.getByTestId('attention-summary-start-evaluation'));
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it('does not offer it on a closed attention', async () => {
    mockLoad.mockResolvedValue(facts('LOW', true));
    mockPatient.mockResolvedValue(filledPatientView({ editable: false }));
    await renderSummary();
    await screen.findByTestId('summary-evaluation-pending');
    expect(screen.queryByTestId('attention-summary-start-evaluation')).toBeNull();
  });

  it('shows the last confirmed evaluation and no longer offers the first one', async () => {
    mockLoad.mockResolvedValue(withEvaluations());
    await renderSummary();
    expect(await screen.findByTestId('summary-evaluation-bleeding')).toHaveTextContent(
      'Sangrado: 600 mL',
      { exact: false },
    );
    expect(screen.getByTestId('summary-evaluation-pressure')).toHaveTextContent(
      'Presión arterial: 100/60 mmHg',
      { exact: false },
    );
    expect(screen.getByTestId('summary-evaluation-heart-rate')).toHaveTextContent(
      'Frecuencia cardíaca: 110 lpm',
      { exact: false },
    );
    expect(screen.getByTestId('summary-evaluation-ic')).toHaveTextContent(
      'Índice de choque: 1,10',
      { exact: false },
    );
    expect(screen.getByTestId('summary-evaluation-count')).toHaveTextContent(
      '1 evaluación registrada',
      { exact: false },
    );
    expect(screen.queryByTestId('summary-evaluation-pending')).toBeNull();
    expect(screen.queryByTestId('attention-summary-start-evaluation')).toBeNull();
  });

  it('shows the last one by time and how many there are', async () => {
    mockLoad.mockResolvedValue(withEvaluations(3));
    await renderSummary();
    expect(await screen.findByTestId('summary-evaluation-bleeding')).toHaveTextContent(
      'Sangrado: 800 mL',
      { exact: false },
    );
    expect(screen.getByTestId('summary-evaluation-count')).toHaveTextContent(
      '3 evaluaciones registradas',
      { exact: false },
    );
  });

  it('says the shock index was not calculated when the rules could not', async () => {
    mockLoad.mockResolvedValue(withEvaluations(1, null));
    await renderSummary();
    expect(await screen.findByTestId('summary-evaluation-ic')).toHaveTextContent(
      'Índice de choque: Sin calcular',
      { exact: false },
    );
  });

  it('shows the evaluation of a closed attention without any action', async () => {
    mockLoad.mockResolvedValue({ ...withEvaluations(), attention: closedAttention() });
    mockPatient.mockResolvedValue(filledPatientView({ editable: false }));
    await renderSummary();
    expect(await screen.findByTestId('summary-evaluation-bleeding')).toBeTruthy();
    expect(screen.queryByTestId('attention-summary-start-evaluation')).toBeNull();
  });
});

describe('AttentionSummaryScreen · diagnosis result (HU-04)', () => {
  const withEvaluation = (closed = false): HeaderFacts => ({
    ...facts('LOW', closed),
    measurements: [{ event: measurementFor({ draft: completeDraft() }), ic: 1.1 }],
  });

  const renderSummary = async (onViewDiagnosis = jest.fn(), userId: string | null = 'user-1') => {
    await render(
      <AttentionSummaryScreen
        attentionId={HEADER_ATTENTION_ID}
        onBack={jest.fn()}
        userId={userId}
        onViewDiagnosis={onViewDiagnosis}
      />,
    );
    return onViewDiagnosis;
  };

  it('says the HPP is confirmed with the criterion, and opens the result', async () => {
    mockLoad.mockResolvedValue(withEvaluation());
    mockDiagnosis.mockResolvedValue(viewOf(confirmedDiagnosis()));
    const onViewDiagnosis = await renderSummary();
    expect(await screen.findByTestId('summary-diagnosis')).toHaveTextContent(
      'Hemorragia confirmada (criterio A)',
      { exact: false },
    );
    expect(mockDiagnosis).toHaveBeenCalledWith(HEADER_ATTENTION_ID, 'user-1');
    await fireEvent.press(screen.getByTestId('attention-summary-view-diagnosis'));
    expect(onViewDiagnosis).toHaveBeenCalledTimes(1);
  });

  it('says the criterion of the first confirmation (B)', async () => {
    mockLoad.mockResolvedValue(withEvaluation());
    mockDiagnosis.mockResolvedValue(viewOf(confirmedByB()));
    await renderSummary();
    expect(await screen.findByTestId('summary-diagnosis')).toHaveTextContent(
      'Hemorragia confirmada (criterio B)',
      { exact: false },
    );
  });

  it('says it does not meet the definition', async () => {
    mockLoad.mockResolvedValue(withEvaluation());
    mockDiagnosis.mockResolvedValue(viewOf(notMetDiagnosis()));
    await renderSummary();
    expect(await screen.findByTestId('summary-diagnosis')).toHaveTextContent(
      'No cumple con la definición',
      { exact: false },
    );
    expect(screen.queryByTestId('summary-closed')).toBeNull();
  });

  it('shows neither the result nor «Ver resultado» while there is no evaluation', async () => {
    mockLoad.mockResolvedValue(facts('LOW'));
    await renderSummary();
    await screen.findByTestId('summary-evaluation-pending');
    expect(screen.queryByTestId('attention-summary-diagnosis')).toBeNull();
    expect(screen.queryByTestId('attention-summary-view-diagnosis')).toBeNull();
  });

  it('still opens the result when the result could not be read, and says nothing of it', async () => {
    mockLoad.mockResolvedValue(withEvaluation());
    mockDiagnosis.mockResolvedValue({ ok: false, error: 'REGLAS_NO_DISPONIBLES' });
    await renderSummary();
    expect(await screen.findByTestId('summary-evaluation-bleeding')).toBeTruthy();
    expect(screen.queryByTestId('summary-diagnosis')).toBeNull();
    expect(screen.getByTestId('attention-summary-view-diagnosis')).toBeTruthy();
  });

  it('still shows the summary when reading the result fails', async () => {
    mockLoad.mockResolvedValue(withEvaluation());
    mockDiagnosis.mockRejectedValue(new Error('no abre'));
    await renderSummary();
    expect(await screen.findByTestId('summary-evaluation-bleeding')).toBeTruthy();
    expect(screen.queryByTestId('summary-diagnosis')).toBeNull();
  });

  it('does not ask for the result without the user of the session', async () => {
    mockLoad.mockResolvedValue(withEvaluation());
    await renderSummary(jest.fn(), null);
    await screen.findByTestId('summary-evaluation-bleeding');
    expect(mockDiagnosis).not.toHaveBeenCalled();
    expect(screen.queryByTestId('summary-diagnosis')).toBeNull();
  });

  it('says a closed attention was closed because it does not meet the definition, read-only', async () => {
    mockLoad.mockResolvedValue(withEvaluation(true));
    mockPatient.mockResolvedValue(filledPatientView({ editable: false }));
    mockDiagnosis.mockResolvedValue(viewOf(notMetDiagnosis(), false));
    await renderSummary();
    expect(await screen.findByTestId('summary-closed')).toHaveTextContent(
      'Atención cerrada: No cumple con la definición',
      { exact: false },
    );
    expect(screen.getByTestId('summary-diagnosis')).toHaveTextContent(
      'No cumple con la definición',
      { exact: false },
    );
    expect(screen.queryByTestId('attention-summary-start-evaluation')).toBeNull();
    expect(screen.queryByTestId('attention-summary-edit-patient')).toBeNull();
    expect(screen.getByTestId('attention-summary-view-diagnosis')).toBeTruthy();
  });

  it('only says the attention is closed when the result cannot be read', async () => {
    mockLoad.mockResolvedValue(withEvaluation(true));
    mockDiagnosis.mockResolvedValue({ ok: false, error: 'REGLAS_NO_DISPONIBLES' });
    await renderSummary();
    expect(await screen.findByTestId('summary-closed')).toHaveTextContent('Atención cerrada', {
      exact: false,
    });
    expect(screen.getByTestId('summary-closed')).not.toHaveTextContent('No cumple', {
      exact: false,
    });
  });

  it('does not say the attention is closed while it is open', async () => {
    mockLoad.mockResolvedValue(withEvaluation());
    await renderSummary();
    await screen.findByTestId('summary-evaluation-bleeding');
    expect(screen.queryByTestId('summary-closed')).toBeNull();
  });
});
