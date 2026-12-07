/**
 * Render tests for P-07 «Manejo inmediato» (HU-11): the first action, the optional leader, the
 * positions of the level with their description, «Hecho» with its time, «Iniciar ABCDE» that never
 * waits for «Hecho» or a leader, a leader that does not meet the rule shown at the field without
 * saving, a failed save that keeps what was typed, a closed attention that is only read, a double
 * tap that saves once, and the loading, the missing attention and the failed read with «Reintentar»
 * (CA-11.1 to CA-11.8). The service of the activation is injected.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type {
  LoadActivationResult,
  SaveActivationInput,
  SaveActivationResult,
} from '../../../../src/features/atencion/application/activation-service';
import type { HeaderFacts } from '../../../../src/features/atencion/application/header-facts';
import { AttentionReadOnlyProvider } from '../../../../src/features/atencion/presentation/read-only-context';
import { ManagementScreen } from '../../../../src/features/manejo/presentation/components/management-screen';
import { MANAGEMENT_TEXTS } from '../../../../src/features/manejo/presentation/management-texts';
import type { ManagementApi } from '../../../../src/features/manejo/presentation/use-management';
import {
  createFakeContactServices,
  MSG_15,
  MSG_16,
  promptOf,
  type FakeContactServices,
} from '../../../support/contact-fakes';
import { openAttention } from '../../../support/header-fixtures';
import {
  activationViewOf,
  DONE_AT,
  DONE_CLOCK,
  doneActivationView,
} from '../../../support/management-views';

jest.mock('../../../../src/features/atencion/infrastructure/attention-services', () => ({
  getManagementServices: () => {
    throw new Error('these tests inject the services');
  },
}));

jest.setTimeout(30_000);

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const mockLoad = jest.fn<Promise<LoadActivationResult>, [string, string]>();
const mockSave = jest.fn<Promise<SaveActivationResult>, [SaveActivationInput, (() => void)?]>();

// El aviso de contacto con el Hospital Padrino (HU-13) se prueba en `contact-panel.test.tsx` y aquí se
// comprueba que la pantalla lo muestra: por omisión no hay nada que pedir (mediana o alta complejidad).
let contact: FakeContactServices;

const services: ManagementApi = {
  loadActivation: (attentionId, userId) => mockLoad(attentionId, userId),
  saveActivation: (input, afterSave) => mockSave(input, afterSave),
  loadContactPrompt: (attentionId, userId, screenId) =>
    contact.loadContactPrompt(attentionId, userId, screenId),
  registerContact: (input, afterSave) => contact.registerContact(input, afterSave),
};

// La línea de tiempo del cronómetro (HU-12) se prueba aparte; aquí lee una atención sin HPP confirmada.
const TIMELINE_SOURCE: {
  load: (id: string) => Promise<HeaderFacts | null>;
  now: () => number;
} = { load: () => Promise.resolve(null), now: () => 0 };

type Overrides = {
  readonly closed?: boolean;
  readonly timelineSource?: typeof TIMELINE_SOURCE;
};

const renderScreen = async ({
  closed = false,
  timelineSource = TIMELINE_SOURCE,
}: Overrides = {}) => {
  const handlers = {
    onStartAbcde: jest.fn(),
    onBack: jest.fn(),
    onOpenAlertSettings: jest.fn(),
    requestSync: jest.fn(),
  };
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <AttentionReadOnlyProvider value={closed}>
        <ManagementScreen
          attentionId="a-1"
          userId="user-1"
          services={services}
          timelineSource={timelineSource}
          {...handlers}
        />
      </AttentionReadOnlyProvider>
    </SafeAreaProvider>,
  );
  return handlers;
};

const renderReady = async (overrides: Overrides = {}) => {
  const handlers = await renderScreen(overrides);
  await screen.findByTestId('management-first-action');
  return handlers;
};

const typeLeader = async (text: string): Promise<void> => {
  await fireEvent.changeText(screen.getByTestId('management-leader'), text);
};

// La lista escrita de posiciones queda fuera del lector de pantalla (la imagen ya la describe).
const HIDDEN = { includeHiddenElements: true } as const;
const positionItem = (id: string) => screen.getByTestId(`position-item-${id}`, HIDDEN);

const savedResult = (leader: string | null, markDone: boolean): SaveActivationResult => ({
  ok: true,
  changed: true,
  activation: { teamDefined: markDone, leader },
  doneAt: markDone ? DONE_AT : null,
});

beforeEach(() => {
  contact = createFakeContactServices(promptOf({ reason: 'STAGE', notices: [] }));
  mockLoad.mockReset();
  mockLoad.mockResolvedValue({ ok: true, view: activationViewOf() });
  mockSave.mockReset();
  mockSave.mockImplementation(async (input, afterSave) => {
    afterSave?.();
    return savedResult(input.leader.trim() === '' ? null : input.leader.trim(), input.markDone);
  });
});

describe('P-07 · loading, missing attention and failed read', () => {
  it('says it is reading while the activation arrives, and asks for the attention of the user', async () => {
    mockLoad.mockImplementation(() => new Promise(() => undefined));
    await renderScreen();
    expect(screen.getByTestId('management-status')).toHaveTextContent(MANAGEMENT_TEXTS.loading);
    expect(mockLoad).toHaveBeenCalledWith('a-1', 'user-1');
    expect(screen.queryByTestId('management-done')).toBeNull();
    expect(screen.getByTestId('management-back')).toBeTruthy();
  });

  it('says the attention was not found and only offers to go back', async () => {
    mockLoad.mockResolvedValue({ ok: false, error: 'ATENCION_NO_ENCONTRADA' });
    const handlers = await renderScreen();
    expect(await screen.findByTestId('management-status')).toHaveTextContent(
      MANAGEMENT_TEXTS.notFound,
    );
    expect(screen.queryByTestId('management-start-abcde')).toBeNull();
    await fireEvent.press(screen.getByTestId('management-back'));
    expect(handlers.onBack).toHaveBeenCalledTimes(1);
  });

  it('says it could not read and reads again with «Reintentar»', async () => {
    mockLoad.mockRejectedValueOnce(new Error('disk'));
    await renderScreen();
    expect(await screen.findByText(MANAGEMENT_TEXTS.readError)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('status-notice-action'));
    expect(await screen.findByTestId('management-first-action')).toBeTruthy();
    expect(mockLoad).toHaveBeenCalledTimes(2);
  });
});

describe('P-07 · what it shows (CA-11.1, CA-11.2, CA-11.8)', () => {
  it('shows the first action, the optional leader and the two actions', async () => {
    await renderReady();
    expect(screen.getByRole('header', { name: 'Manejo inmediato' })).toBeTruthy();
    expect(screen.getByTestId('management-first-action')).toHaveTextContent(
      'Defina el Líder y establezca las posiciones',
    );
    expect(screen.getByText('Líder de la atención (opcional)')).toBeTruthy();
    expect(screen.getByLabelText('Líder de la atención, opcional')).toBeTruthy();
    expect(screen.getByTestId('leader-help')).toHaveTextContent(MANAGEMENT_TEXTS.leaderHelp);
    expect(screen.getByTestId('management-leader').props.value).toBe('');
    expect(screen.getByTestId('management-done')).toBeTruthy();
    expect(screen.getByTestId('management-start-abcde')).toBeTruthy();
    expect(screen.queryByTestId('management-done-at')).toBeNull();
  });

  it('shows the four positions of low complexity, with the uterus and the source of bleeding', async () => {
    await renderReady();
    expect(screen.getByText('Posiciones en baja complejidad')).toBeTruthy();
    expect(positionItem('HEAD')).toHaveTextContent('1. Cabeza');
    expect(positionItem('ARMS')).toHaveTextContent('2. Brazos');
    expect(positionItem('UTERUS')).toHaveTextContent('3. Útero o fuente de sangrado');
    expect(positionItem('LEADER')).toHaveTextContent('4. Líder');
    expect(screen.queryByTestId('position-item-CIRCULATING', HIDDEN)).toBeNull();
    expect(screen.getByTestId('positions-picture').props.accessibilityLabel).toBe(
      'Diagrama de las posiciones del equipo alrededor de la paciente: 1. Cabeza; 2. Brazos; 3. Útero o fuente de sangrado; 4. Líder.',
    );
  });

  it('shows the five positions of medium and high complexity, with the circulating nurse', async () => {
    mockLoad.mockResolvedValue({ ok: true, view: activationViewOf({ level: 'MEDIUM_HIGH' }) });
    await renderReady();
    expect(screen.getByText('Posiciones en mediana y alta complejidad')).toBeTruthy();
    expect(positionItem('LEADER')).toHaveTextContent('1. Líder');
    expect(positionItem('CIRCULATING')).toHaveTextContent('2. Circulante');
    expect(positionItem('UTERUS')).toHaveTextContent('5. Útero');
    expect(screen.getByTestId('position-marker-CIRCULATING')).toBeTruthy();
  });

  it('shows the leader and the time of «Hecho» that were already saved', async () => {
    mockLoad.mockResolvedValue({ ok: true, view: doneActivationView('Dra. Perez') });
    await renderReady();
    expect(screen.getByTestId('management-leader').props.value).toBe('Dra. Perez');
    expect(screen.getByTestId('management-done-at')).toHaveTextContent(`Hecho a las ${DONE_CLOCK}`);
  });
});

describe('P-07 · «Hecho» (CA-11.3, CA-11.7)', () => {
  it('saves the leader and the mark, shows the time and asks for a sync pass', async () => {
    const handlers = await renderReady();
    await typeLeader('  Dra. Perez ');
    await fireEvent.press(screen.getByTestId('management-done'));
    expect(await screen.findByTestId('management-done-at')).toHaveTextContent(
      `Hecho a las ${DONE_CLOCK}`,
    );
    expect(mockSave).toHaveBeenCalledWith(
      { attentionId: 'a-1', userId: 'user-1', leader: '  Dra. Perez ', markDone: true },
      handlers.requestSync,
    );
    expect(handlers.requestSync).toHaveBeenCalledTimes(1);
    expect(handlers.onStartAbcde).not.toHaveBeenCalled();
    expect(screen.getByTestId('management-leader').props.value).toBe('Dra. Perez');
  });

  it('marks «Hecho» without a leader', async () => {
    const handlers = await renderReady();
    await fireEvent.press(screen.getByTestId('management-done'));
    expect(await screen.findByTestId('management-done-at')).toBeTruthy();
    expect(mockSave).toHaveBeenCalledWith(
      { attentionId: 'a-1', userId: 'user-1', leader: '', markDone: true },
      handlers.requestSync,
    );
  });

  it('disables the buttons while saving, so a double tap saves once', async () => {
    let finish: (result: SaveActivationResult) => void = () => undefined;
    mockSave.mockImplementation(
      () =>
        new Promise<SaveActivationResult>((resolve) => {
          finish = resolve;
        }),
    );
    await renderReady();
    await fireEvent.press(screen.getByTestId('management-done'));
    await fireEvent.press(screen.getByTestId('management-done'));
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('management-done').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(screen.getByTestId('management-start-abcde').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(screen.getByTestId('management-leader').props.editable).toBe(false);
    await act(async () => {
      finish(savedResult(null, true));
    });
    expect(await screen.findByTestId('management-done-at')).toBeTruthy();
    expect(screen.getByTestId('management-done').props.accessibilityState).toMatchObject({
      disabled: false,
    });
  });

  it('keeps what was typed and says it could not save when the storage fails', async () => {
    mockSave.mockRejectedValueOnce(new Error('disk full'));
    await renderReady();
    await typeLeader('Dra. Perez');
    await fireEvent.press(screen.getByTestId('management-done'));
    expect(await screen.findByText(MANAGEMENT_TEXTS.saveFailed)).toBeTruthy();
    expect(screen.getByTestId('management-leader').props.value).toBe('Dra. Perez');
    expect(screen.queryByTestId('management-done-at')).toBeNull();
    // Se puede intentar de nuevo.
    await fireEvent.press(screen.getByTestId('management-done'));
    expect(await screen.findByTestId('management-done-at')).toBeTruthy();
    expect(screen.queryByText(MANAGEMENT_TEXTS.saveFailed)).toBeNull();
  });

  it('says the limit of changes was reached', async () => {
    mockSave.mockResolvedValueOnce({ ok: false, error: 'LIMITE_DE_ACTIVACIONES' });
    await renderReady();
    await typeLeader('Dra. Perez');
    await fireEvent.press(screen.getByTestId('management-done'));
    expect(await screen.findByText(MANAGEMENT_TEXTS.limitReached)).toBeTruthy();
  });

  it('says the attention was closed meanwhile', async () => {
    mockSave.mockResolvedValueOnce({ ok: false, error: 'ATENCION_CERRADA' });
    await renderReady();
    await fireEvent.press(screen.getByTestId('management-done'));
    expect(await screen.findByText(MANAGEMENT_TEXTS.closed)).toBeTruthy();
  });
});

describe('P-07 · the leader that does not meet the rule (CA-11.4, CA-11.6)', () => {
  it('shows the error at the field and saves nothing with «Hecho»', async () => {
    await renderReady();
    await typeLeader('@@@');
    await fireEvent.press(screen.getByTestId('management-done'));
    expect(await screen.findByTestId('leader-error')).toHaveTextContent('Use letras, números');
    expect(mockSave).not.toHaveBeenCalled();
    expect(screen.queryByTestId('management-done-at')).toBeNull();
  });

  it('clears the error as soon as the text is changed', async () => {
    await renderReady();
    await typeLeader('@@@');
    await fireEvent.press(screen.getByTestId('management-done'));
    await screen.findByTestId('leader-error');
    await typeLeader('Dra');
    expect(screen.queryByTestId('leader-error')).toBeNull();
  });

  it('stays on the screen with «Iniciar ABCDE» and shows the error', async () => {
    const handlers = await renderReady();
    await typeLeader('@@@');
    await fireEvent.press(screen.getByTestId('management-start-abcde'));
    expect(await screen.findByTestId('leader-error')).toBeTruthy();
    expect(handlers.onStartAbcde).not.toHaveBeenCalled();
    expect(mockSave).not.toHaveBeenCalled();
  });

  it('limits what can be typed to 40 characters', async () => {
    await renderReady();
    expect(screen.getByTestId('management-leader').props.maxLength).toBe(40);
  });
});

describe('P-07 · «Iniciar ABCDE» (CA-11.5)', () => {
  it('opens the ABCDE without «Hecho» and without a leader, and saves nothing', async () => {
    const handlers = await renderReady();
    await fireEvent.press(screen.getByTestId('management-start-abcde'));
    expect(handlers.onStartAbcde).toHaveBeenCalledTimes(1);
    expect(mockSave).not.toHaveBeenCalled();
  });

  it('opens the ABCDE without writing again when the leader did not change', async () => {
    mockLoad.mockResolvedValue({ ok: true, view: doneActivationView('Dra. Perez') });
    const handlers = await renderReady();
    await fireEvent.press(screen.getByTestId('management-start-abcde'));
    expect(handlers.onStartAbcde).toHaveBeenCalledTimes(1);
    expect(mockSave).not.toHaveBeenCalled();
  });

  it('saves a leader that was typed and not confirmed, without marking «Hecho», and then opens it', async () => {
    const handlers = await renderReady();
    await typeLeader('Dr. Gomez');
    await fireEvent.press(screen.getByTestId('management-start-abcde'));
    await waitFor(() => expect(handlers.onStartAbcde).toHaveBeenCalledTimes(1));
    expect(mockSave).toHaveBeenCalledWith(
      { attentionId: 'a-1', userId: 'user-1', leader: 'Dr. Gomez', markDone: false },
      handlers.requestSync,
    );
  });

  it('stays here and says it when that leader could not be saved', async () => {
    mockSave.mockRejectedValueOnce(new Error('disk full'));
    const handlers = await renderReady();
    await typeLeader('Dr. Gomez');
    await fireEvent.press(screen.getByTestId('management-start-abcde'));
    expect(await screen.findByText(MANAGEMENT_TEXTS.saveFailed)).toBeTruthy();
    expect(handlers.onStartAbcde).not.toHaveBeenCalled();
    expect(screen.getByTestId('management-leader').props.value).toBe('Dr. Gomez');
  });

  it('goes back to the stage with «Volver al estadio»', async () => {
    const handlers = await renderReady();
    await fireEvent.press(screen.getByTestId('management-back'));
    expect(handlers.onBack).toHaveBeenCalledTimes(1);
  });
});

describe('P-07 · a closed attention is only read (D11-08)', () => {
  it('shows the saved leader and time without buttons to change them when the attention is closed', async () => {
    mockLoad.mockResolvedValue({
      ok: true,
      view: doneActivationView('Dra. Perez', { open: false }),
    });
    await renderReady();
    expect(screen.getByTestId('management-read-only')).toHaveTextContent(MANAGEMENT_TEXTS.closed);
    expect(screen.getByTestId('management-leader').props.value).toBe('Dra. Perez');
    expect(screen.getByTestId('management-leader').props.editable).toBe(false);
    expect(screen.getByTestId('management-done-at')).toHaveTextContent(`Hecho a las ${DONE_CLOCK}`);
    expect(screen.queryByTestId('management-done')).toBeNull();
    expect(screen.queryByTestId('management-start-abcde')).toBeNull();
    expect(screen.getByTestId('management-back')).toBeTruthy();
  });

  it('is read only too when the header says the attention is closed', async () => {
    await renderReady({ closed: true });
    expect(screen.getByTestId('management-read-only')).toBeTruthy();
    expect(screen.getByTestId('management-leader').props.editable).toBe(false);
    expect(screen.queryByTestId('management-done')).toBeNull();
    expect(screen.queryByTestId('management-start-abcde')).toBeNull();
  });
});

describe('P-07 · stopwatch and timeline (HU-12, CA-12.12)', () => {
  it('asks to verify the time and start the stopwatch and the ABCDE in low complexity', async () => {
    await renderReady();
    expect(screen.getByTestId('management-verify-time')).toHaveTextContent(
      'Verifique la hora, inicie el cronómetro y el ABCDE',
    );
  });

  it('asks to think about the intervention times in medium and high complexity', async () => {
    mockLoad.mockResolvedValue({ ok: true, view: activationViewOf({ level: 'MEDIUM_HIGH' }) });
    await renderReady();
    expect(screen.getByTestId('management-verify-time')).toHaveTextContent(
      'Verifique la hora, inicie el cronómetro y piense en los tiempos de intervención',
    );
  });

  it('shows the timeline with the milestones once the hemorrhage is confirmed', async () => {
    const confirmedAt = 10_000_000;
    const facts: HeaderFacts = {
      attention: openAttention(),
      events: [],
      measurements: [],
      stage: null,
      confirmed: true,
      massive: false,
      confirmedAt,
      milestones: [
        { minute: 5, label: 'diagnóstico' },
        { minute: 10, label: 'manejo con medicamentos' },
      ],
    };
    await renderReady({
      timelineSource: {
        load: () => Promise.resolve(facts),
        now: () => confirmedAt + 6 * 60_000,
      },
    });
    expect(await screen.findByTestId('timeline-points')).toBeTruthy();
    expect(screen.getByTestId('timeline-state-5')).toHaveTextContent('Alcanzado');
    expect(screen.getByTestId('timeline-state-10')).toHaveTextContent('Próximo');
  });

  it('opens the settings of the alerts from the timeline', async () => {
    const handlers = await renderReady();
    await fireEvent.press(await screen.findByTestId('timeline-settings'));
    expect(handlers.onOpenAlertSettings).toHaveBeenCalledTimes(1);
  });
});

describe('P-07 · contacto con el Hospital Padrino (HU-13, CA-13.6 a CA-13.8)', () => {
  it('shows no contact notice when the rules ask for none (medium or high complexity, CA-13.8)', async () => {
    mockLoad.mockResolvedValue({ ok: true, view: activationViewOf({ level: 'MEDIUM_HIGH' }) });
    await renderReady();
    await waitFor(() => expect(contact.loads).toHaveLength(1));
    expect(contact.loads[0]).toEqual({ attentionId: 'a-1', userId: 'user-1', screen: 'P-07' });
    expect(screen.queryByTestId('management-contact')).toBeNull();
  });

  it('shows MSG-16 in low complexity, stage II (CA-13.6)', async () => {
    contact.prompt = promptOf({ reason: 'STAGE', notices: [MSG_16] });
    await renderReady();
    expect(await screen.findByTestId('management-contact-MSG-16')).toHaveTextContent(MSG_16.text);
    expect(screen.queryByTestId('management-contact-MSG-15')).toBeNull();
    expect(screen.getByTestId('management-contact-done')).toBeTruthy();
  });

  it('shows the referral MSG-15 first and MSG-16 in low complexity, stage III (CA-13.7)', async () => {
    contact.prompt = promptOf({ reason: 'STAGE', notices: [MSG_15, MSG_16] });
    await renderReady();
    expect(await screen.findByTestId('management-contact-MSG-15')).toHaveTextContent(
      'Inicie proceso de remisión como Urgencia Vital',
      { exact: false },
    );
    expect(screen.getByTestId('management-contact-MSG-16')).toBeTruthy();
  });

  it('registers «Hecho» with the reason of the stage and asks for the sync', async () => {
    contact.prompt = promptOf({ reason: 'STAGE', notices: [MSG_16] });
    const handlers = await renderReady();
    await fireEvent.press(await screen.findByTestId('management-contact-done'));
    await waitFor(() => expect(contact.registrations).toHaveLength(1));
    expect(contact.registrations[0]).toEqual({
      attentionId: 'a-1',
      userId: 'user-1',
      screen: 'P-07',
    });
    await waitFor(() => expect(handlers.requestSync).toHaveBeenCalledTimes(1));
  });
});
