/**
 * Render tests for P-13 «Historial de mediciones» (E-09): the table with one row per measurement
 * from the most recent to the oldest, each with time, volume, TAS, TAD, FC, IC, result and stage;
 * the row that a screen reader says whole; the note about the stage; the empty table and the list of
 * steps that is empty until those stories exist; «Volver» always there; and the loading, the missing
 * rules, the missing attention and the failed read with «Reintentar» (CA-E09.1 to CA-E09.6). The
 * service of the attention is injected.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { LoadHistoryResult } from '../../../../src/features/atencion/application/clinical-flow-service';
import { HistoryScreen } from '../../../../src/features/evaluacion/presentation/history/history-screen';
import { HISTORY_TEXTS } from '../../../../src/features/evaluacion/presentation/history/history-texts';
import type { HistoryServices } from '../../../../src/features/evaluacion/presentation/history/use-history';
import { historyViewOf, threeRows } from '../../../support/history-views';

const mockLoad = jest.fn<Promise<LoadHistoryResult>, [string, string]>();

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

const services: HistoryServices = {
  loadHistory: (attentionId, userId) => mockLoad(attentionId, userId),
};

const renderScreen = async (fontScale = 1) => {
  const handlers = { onBack: jest.fn() };
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <HistoryScreen
        attentionId="a-1"
        userId="user-1"
        services={services}
        fontScale={fontScale}
        {...handlers}
      />
    </SafeAreaProvider>,
  );
  return handlers;
};

beforeEach(() => {
  mockLoad.mockReset();
});

describe('P-13 · loading', () => {
  it('says it is reading while the history arrives, and asks for the attention of the user', async () => {
    mockLoad.mockReturnValue(new Promise(() => undefined));
    await renderScreen();
    expect(screen.getByTestId('history-loading')).toHaveTextContent(HISTORY_TEXTS.loading);
    expect(mockLoad).toHaveBeenCalledWith('a-1', 'user-1');
  });
});

describe('P-13 · the table (CA-E09.1, CA-E09.3, CA-E09.4)', () => {
  beforeEach(() => {
    mockLoad.mockResolvedValue(historyViewOf());
  });

  it('shows the title and a header with the eight columns', async () => {
    await renderScreen();
    expect(await screen.findByText(HISTORY_TEXTS.title)).toBeTruthy();
    const header = within(screen.getByTestId('history-header'));
    for (const title of [
      'Fecha y hora',
      'Volumen',
      'TAS',
      'TAD',
      'FC',
      'IC',
      'Resultado',
      'Estadio',
    ]) {
      expect(header.getByText(title)).toBeTruthy();
    }
  });

  it('shows one row per measurement, the most recent first', async () => {
    await renderScreen();
    const table = await screen.findByTestId('history-table');
    const rows = within(table).getAllByTestId(/^history-row-/);
    expect(rows.map((row) => row.props.testID)).toEqual([
      'history-row-3',
      'history-row-2',
      'history-row-1',
    ]);
  });

  it('shows the time, volume, vital signs, IC, result and stage of each measurement', async () => {
    await renderScreen();
    await screen.findByTestId('history-table');
    expect(screen.getByTestId('history-cell-1-dateTime')).toHaveTextContent('03/12/2026 22:30');
    expect(screen.getByTestId('history-cell-1-volume')).toHaveTextContent('1200 mL');
    expect(screen.getByTestId('history-cell-1-systolic')).toHaveTextContent('90');
    expect(screen.getByTestId('history-cell-1-diastolic')).toHaveTextContent('60');
    expect(screen.getByTestId('history-cell-1-heartRate')).toHaveTextContent('120');
    expect(screen.getByTestId('history-cell-1-shockIndex')).toHaveTextContent('1,33');
    expect(screen.getByTestId('history-cell-1-result')).toHaveTextContent('Cumple');
    expect(screen.getByTestId('history-cell-1-stage')).toHaveTextContent('Estadio II');
    expect(screen.getByTestId('history-cell-3-result')).toHaveTextContent('No cumple');
    expect(screen.getByTestId('history-cell-2-stage')).toHaveTextContent('Estadio I');
  });

  it('says the result with words, not only with a color (CA-E09.3)', async () => {
    await renderScreen();
    await screen.findByTestId('history-table');
    expect(screen.getByTestId('history-cell-2-result')).toHaveTextContent('Cumple');
    expect(screen.getByTestId('history-cell-3-result')).toHaveTextContent('No cumple');
  });

  it('says each row whole for a screen reader, with every value after its header (CA-E09.5)', async () => {
    await renderScreen();
    const row = await screen.findByTestId('history-row-1');
    expect(row.props.accessible).toBe(true);
    expect(row.props.accessibilityLabel).toBe(
      [
        'Medición 1',
        'Fecha y hora: 03/12/2026 22:30',
        'Volumen: 1200 mL',
        'Tensión sistólica: 90',
        'Tensión diastólica: 60',
        'Frecuencia cardíaca: 120',
        'Índice de choque: 1,33',
        'Resultado: Cumple',
        'Estadio: Estadio II',
      ].join('. '),
    );
  });

  it('names the table for a screen reader and scrolls sideways', async () => {
    await renderScreen();
    expect((await screen.findByTestId('history-table')).props.accessibilityLabel).toBe(
      HISTORY_TEXTS.tableLabel,
    );
    expect(screen.getByTestId('history-scroll').props.horizontal).toBe(true);
  });

  it('says that the stage of a row is the one that measurement calculates', async () => {
    await renderScreen();
    expect(await screen.findByTestId('history-stage-note')).toHaveTextContent(
      HISTORY_TEXTS.stageNote,
    );
  });

  it('says «Sin estadio» and «Sin dato» where there is none', async () => {
    mockLoad.mockResolvedValue(
      historyViewOf([{ ...threeRows()[2]!, result: 'NOT_MET', stage: null, shockIndex: null }]),
    );
    await renderScreen();
    expect(await screen.findByTestId('history-cell-1-stage')).toHaveTextContent('Sin estadio');
    expect(screen.getByTestId('history-cell-1-shockIndex')).toHaveTextContent('Sin dato');
  });

  it('widens the columns when the text of the system is larger, up to double', async () => {
    await renderScreen(1);
    const normal = (await screen.findByTestId('history-cell-1-dateTime')).props.style;
    await screen.unmount();
    mockLoad.mockResolvedValue(historyViewOf());
    await renderScreen(5);
    const large = (await screen.findByTestId('history-cell-1-dateTime')).props.style;
    // El Text de react-native-paper anida los estilos; flatten los aplana a cualquier profundidad.
    const widthOf = (style: unknown): number =>
      (StyleSheet.flatten(style as Parameters<typeof StyleSheet.flatten>[0]) as { width?: number })
        .width ?? 0;
    expect(widthOf(normal)).toBe(150);
    expect(widthOf(large)).toBe(300);
  });
});

describe('P-13 · steps and interventions (CA-E09.2)', () => {
  it('says there are none yet, and keeps the title of the list', async () => {
    mockLoad.mockResolvedValue(historyViewOf());
    await renderScreen();
    expect(await screen.findByText(HISTORY_TEXTS.stepsTitle)).toBeTruthy();
    expect(screen.getByTestId('history-steps-empty')).toHaveTextContent(HISTORY_TEXTS.stepsEmpty);
  });
});

describe('P-13 · without measurements', () => {
  it('says there are none, with no table', async () => {
    mockLoad.mockResolvedValue(historyViewOf([]));
    await renderScreen();
    expect(await screen.findByTestId('history-empty')).toHaveTextContent(HISTORY_TEXTS.empty);
    expect(screen.queryByTestId('history-table')).toBeNull();
    expect(screen.queryByTestId('history-stage-note')).toBeNull();
  });
});

describe('P-13 · «Volver»', () => {
  it('is there with a history, and calls the way back', async () => {
    mockLoad.mockResolvedValue(historyViewOf());
    const handlers = await renderScreen();
    await fireEvent.press(await screen.findByTestId('history-back'));
    expect(handlers.onBack).toHaveBeenCalledTimes(1);
  });

  it('is there for a closed attention too: the history is read-only', async () => {
    mockLoad.mockResolvedValue(historyViewOf(threeRows(), false));
    await renderScreen();
    expect(await screen.findByTestId('history-back')).toBeTruthy();
    expect(screen.getByTestId('history-table')).toBeTruthy();
  });

  it('is there without measurements', async () => {
    mockLoad.mockResolvedValue(historyViewOf([]));
    await renderScreen();
    expect(await screen.findByTestId('history-back')).toBeTruthy();
  });
});

describe('P-13 · errors (CA-E09.6)', () => {
  it('says the rules are not available, and offers «Reintentar» and «Volver»', async () => {
    mockLoad.mockResolvedValue({ ok: false, error: 'REGLAS_NO_DISPONIBLES' });
    await renderScreen();
    expect(await screen.findByTestId('history-rules-unavailable')).toHaveTextContent(
      HISTORY_TEXTS.rulesUnavailable,
      { exact: false },
    );
    expect(screen.getByTestId('history-retry')).toBeTruthy();
    expect(screen.getByTestId('history-back')).toBeTruthy();
  });

  it('says the attention was not found, with no «Reintentar»', async () => {
    mockLoad.mockResolvedValue({ ok: false, error: 'ATENCION_NO_ENCONTRADA' });
    await renderScreen();
    expect(await screen.findByTestId('history-error')).toHaveTextContent(HISTORY_TEXTS.notFound, {
      exact: false,
    });
    expect(screen.queryByTestId('history-retry')).toBeNull();
    expect(screen.getByTestId('history-back')).toBeTruthy();
  });

  it('says it could not read when the database fails, and «Reintentar» reads again', async () => {
    mockLoad.mockRejectedValueOnce(new Error('disk I/O error'));
    mockLoad.mockResolvedValue(historyViewOf());
    await renderScreen();
    expect(await screen.findByTestId('history-error')).toHaveTextContent(HISTORY_TEXTS.readError, {
      exact: false,
    });
    await fireEvent.press(screen.getByTestId('history-retry'));
    expect(await screen.findByTestId('history-table')).toBeTruthy();
    expect(mockLoad).toHaveBeenCalledTimes(2);
  });
});
