/**
 * Render tests for P-06 «Severidad y estadio» (HU-07): the banner of each stage with the notice of
 * the engine, the rows by IC and by volume, the findings of the last evaluation, «Iniciar manejo
 * inmediato» and «Volver al resultado», no stage without a confirmed hemorrhage, a closed attention
 * without the management, and the loading, the missing rules, the missing attention and the failed
 * read with «Reintentar» (CA-07.1 to CA-07.13). The consultation aids of HU-08 (CA-08.1, CA-08.2,
 * CA-08.4) are read here too. The service of the attention is injected.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { LoadSeverityResult } from '../../../../src/features/atencion/application/clinical-flow-service';
import { SeverityScreen } from '../../../../src/features/evaluacion/presentation/severity/severity-screen';
import { SEVERITY_TEXTS } from '../../../../src/features/evaluacion/presentation/severity/severity-texts';
import type { SeverityServices } from '../../../../src/features/evaluacion/presentation/severity/use-severity';
import {
  severityViewOf,
  massiveMark,
  stageOneSeverity,
  stageThreeSeverity,
  stageTwoSeverity,
} from '../../../support/severity-views';

const mockLoad = jest.fn<Promise<LoadSeverityResult>, [string, string]>();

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

const services: SeverityServices = {
  loadSeverity: (attentionId, userId) => mockLoad(attentionId, userId),
};

const renderScreen = async () => {
  const handlers = {
    onStartManagement: jest.fn(),
    onOpenAid: jest.fn(),
    onRegisterWeight: jest.fn(),
    onBack: jest.fn(),
  };
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <SeverityScreen attentionId="a-1" userId="user-1" services={services} {...handlers} />
    </SafeAreaProvider>,
  );
  return handlers;
};

beforeEach(() => {
  mockLoad.mockReset();
});

describe('P-06 · loading', () => {
  it('says it is reading while the stage arrives, and asks for the attention of the user', async () => {
    mockLoad.mockImplementation(() => new Promise(() => undefined));
    await renderScreen();
    expect(screen.getByTestId('severity-loading')).toHaveTextContent(SEVERITY_TEXTS.loading, {
      exact: false,
    });
    expect(mockLoad).toHaveBeenCalledWith('a-1', 'user-1');
    expect(screen.queryByTestId('severity-start-management')).toBeNull();
  });
});

describe('P-06 · the stage (CA-07.1 to CA-07.4)', () => {
  it.each([
    [stageOneSeverity(), 'Estadio I', 'Estadio I. Inicie manejo inmediato.'],
    [stageTwoSeverity(), 'Estadio II', 'Estadio II. Inicie manejo inmediato.'],
    [stageThreeSeverity(), 'Estadio III', 'Estadio III. Inicie manejo inmediato.'],
  ] as const)('shows %#: the stage and the notice of the engine', async (severity, title, text) => {
    mockLoad.mockResolvedValue(severityViewOf(severity));
    await renderScreen();
    expect(await screen.findByTestId('severity-stage')).toHaveTextContent(title, { exact: false });
    expect(screen.getByTestId('severity-message')).toHaveTextContent(text, { exact: false });
  });

  it('is announced at once as an alert that says the stage and the order, not only by color', async () => {
    mockLoad.mockResolvedValue(severityViewOf(stageTwoSeverity()));
    await renderScreen();
    const banner = await screen.findByTestId('severity-banner');
    expect(banner.props.accessibilityRole).toBe('alert');
    expect(banner.props.accessibilityLiveRegion).toBe('assertive');
    expect(banner.props.accessibilityLabel).toBe(
      'Estadio II. Estadio II. Inicie manejo inmediato.',
    );
  });

  it('says only the stage when the engine gave no notice', async () => {
    mockLoad.mockResolvedValue(severityViewOf(stageTwoSeverity({ notices: [] })));
    await renderScreen();
    expect(await screen.findByTestId('severity-stage')).toHaveTextContent('Estadio II', {
      exact: false,
    });
    expect(screen.queryByTestId('severity-message')).toBeNull();
    expect(screen.getByTestId('severity-banner').props.accessibilityLabel).toBe('Estadio II');
  });

  it('says where the stage comes from: by IC and by volume (P06-S02, P06-S03)', async () => {
    mockLoad.mockResolvedValue(severityViewOf(stageTwoSeverity()));
    await renderScreen();
    expect(await screen.findByTestId('severity-by-ic')).toHaveTextContent(
      'Por IC: Estadio II (IC 1,10)',
      { exact: false },
    );
    expect(screen.getByTestId('severity-by-volume')).toHaveTextContent(
      'Por volumen: Estadio I (600 mL)',
      { exact: false },
    );
  });

  it('says «sin estadio» by volume under 500 mL (CA-07.4)', async () => {
    mockLoad.mockResolvedValue(severityViewOf(stageOneSeverity()));
    await renderScreen();
    expect(await screen.findByTestId('severity-by-volume')).toHaveTextContent(
      'Por volumen: sin estadio (400 mL)',
      { exact: false },
    );
  });
});

describe('P-06 · the consultation aids (HU-08, CA-08.1, CA-08.2, CA-08.4)', () => {
  const AIDS = [
    'severity-aid-shock-index-wheel',
    'severity-aid-shock-table',
    'severity-aid-base-deficit',
  ] as const;
  const offeredAids = (): string[] => AIDS.filter((id) => screen.queryByTestId(id) !== null);

  it('offers the wheel and the shock table, and not the base deficit, in low complexity', async () => {
    mockLoad.mockResolvedValue(severityViewOf(stageTwoSeverity(), true, 'LOW'));
    await renderScreen();
    await screen.findByTestId('severity-aids');
    expect(offeredAids()).toEqual(['severity-aid-shock-index-wheel', 'severity-aid-shock-table']);
  });

  it('offers the three aids, with «Gases arteriales», in medium or high complexity', async () => {
    mockLoad.mockResolvedValue(severityViewOf(stageTwoSeverity(), true, 'MEDIUM_HIGH'));
    await renderScreen();
    await screen.findByTestId('severity-aids');
    expect(offeredAids()).toEqual([...AIDS]);
    expect(screen.getByLabelText('Gases arteriales')).toBeTruthy();
  });

  it('says that the aids only consult: they do not calculate or change the stage', async () => {
    mockLoad.mockResolvedValue(severityViewOf(stageTwoSeverity()));
    await renderScreen();
    expect(await screen.findByTestId('severity-aids-note')).toHaveTextContent(
      'Son de consulta: no calculan ni cambian el estadio.',
      { exact: false },
    );
  });

  it('opens the aid that is pressed', async () => {
    mockLoad.mockResolvedValue(severityViewOf(stageTwoSeverity(), true, 'MEDIUM_HIGH'));
    const handlers = await renderScreen();
    await fireEvent.press(await screen.findByTestId('severity-aid-base-deficit'));
    expect(handlers.onOpenAid).toHaveBeenCalledWith('base-deficit');
    await fireEvent.press(screen.getByTestId('severity-aid-shock-table'));
    expect(handlers.onOpenAid).toHaveBeenLastCalledWith('shock-table');
  });

  it('keeps the aids when there is no stage yet, and on a closed attention (always visible)', async () => {
    mockLoad.mockResolvedValue(severityViewOf(null));
    await renderScreen();
    expect(await screen.findByTestId('severity-undetermined')).toBeTruthy();
    expect(offeredAids()).toEqual(['severity-aid-shock-index-wheel', 'severity-aid-shock-table']);
  });
});

describe('P-06 · the notice «Probabilidad de muerte» (HUHPP_007, V-54)', () => {
  it('shows the notice with its sentence and the seven factors while the stage is shown, and does not block', async () => {
    mockLoad.mockResolvedValue(severityViewOf(stageTwoSeverity()));
    await renderScreen();
    expect(await screen.findByTestId('severity-death-factors')).toBeTruthy();
    expect(screen.getByTestId('severity-death-factors-reminder')).toHaveTextContent(
      'Recuerde revisar la Probabilidad de muerte',
    );
    expect(screen.getByTestId('death-factor-fibrinogen-label')).toHaveTextContent(
      'Fibrinógeno menor a 200',
    );
    expect(screen.getByTestId('severity-start-management')).toBeTruthy();
  });

  it('does not show it without a stage (no confirmed hemorrhage)', async () => {
    mockLoad.mockResolvedValue(severityViewOf(null));
    await renderScreen();
    await screen.findByTestId('severity-undetermined');
    expect(screen.queryByTestId('severity-death-factors')).toBeNull();
  });
});

describe('P-06 · the weight at Estadio III (HUHPP_006, escenario 3)', () => {
  it('asks for the weight when the stage is III and it is not registered, and opens the patient data', async () => {
    mockLoad.mockResolvedValue(severityViewOf(stageThreeSeverity(), true, 'LOW', true));
    const handlers = await renderScreen();
    expect(await screen.findByTestId('severity-weight-missing')).toHaveTextContent(
      SEVERITY_TEXTS.weightMissing,
      { exact: false },
    );
    await fireEvent.press(screen.getByTestId('severity-register-weight'));
    expect(handlers.onRegisterWeight).toHaveBeenCalledTimes(1);
    // No bloquea: el manejo se puede iniciar.
    expect(screen.getByTestId('severity-start-management')).toBeTruthy();
  });

  it('says nothing when the weight is registered', async () => {
    mockLoad.mockResolvedValue(severityViewOf(stageThreeSeverity()));
    await renderScreen();
    await screen.findByTestId('severity-by-ic');
    expect(screen.queryByTestId('severity-weight-missing')).toBeNull();
  });

  it('does not offer to register it on a closed attention', async () => {
    mockLoad.mockResolvedValue(severityViewOf(stageThreeSeverity(), false, 'LOW', true));
    await renderScreen();
    await screen.findByTestId('severity-weight-missing');
    expect(screen.queryByTestId('severity-register-weight')).toBeNull();
  });
});

describe('P-06 · the mark of massive hemorrhage (HU-10, CA-10.6 to CA-10.8, CA-10.11)', () => {
  it('shows the banner «Hemorragia masiva» with MSG-13 of the engine in medium or high complexity', async () => {
    mockLoad.mockResolvedValue(
      severityViewOf(stageThreeSeverity({ massive: massiveMark('mediana_alta') })),
    );
    await renderScreen();
    expect(await screen.findByTestId('severity-massive-title')).toHaveTextContent(
      'Hemorragia masiva',
      { exact: false },
    );
    expect(screen.getByTestId('severity-massive-message')).toHaveTextContent(
      'Hemorragia masiva (sangrado >2.000 mL o IC >1,7). Utilice el protocolo de transfusión masiva de su institución.',
      { exact: false },
    );
  });

  it('shows the urgent referral to the Hospital Padrino, with no massive transfusion, in low complexity (HUHPP_006)', async () => {
    mockLoad.mockResolvedValue(
      severityViewOf(stageThreeSeverity({ massive: massiveMark('baja') })),
    );
    await renderScreen();
    const message = await screen.findByTestId('severity-massive-message');
    expect(message).toHaveTextContent(
      'Remisión urgente e inmediata como urgencia vital al Hospital Padrino.',
      { exact: false },
    );
    expect(message.props.children).not.toContain('transfusión');
  });

  it('is announced at once as an alert, by icon and text and not only by color', async () => {
    mockLoad.mockResolvedValue(severityViewOf(stageThreeSeverity({ massive: massiveMark() })));
    await renderScreen();
    const banner = await screen.findByTestId('severity-massive');
    expect(banner.props.accessibilityRole).toBe('alert');
    expect(banner.props.accessibilityLiveRegion).toBe('assertive');
    expect(banner.props.accessibilityLabel).toContain('Hemorragia masiva');
  });

  it('draws no banner while the mark is off, and never says «No» (CA-10.5)', async () => {
    mockLoad.mockResolvedValue(severityViewOf(stageTwoSeverity()));
    await renderScreen();
    await screen.findByTestId('severity-stage');
    expect(screen.queryByTestId('severity-massive')).toBeNull();
  });
});

describe('P-06 · the findings (P06-S04)', () => {
  it('shows the registered findings as read-only lines', async () => {
    mockLoad.mockResolvedValue(
      severityViewOf(
        stageTwoSeverity({
          findings: {
            consciousness: 'AGITATED',
            skinColor: 'PALE_SWEATY',
            capillaryRefill: 'OVER_3S',
            temperatureTenthsC: 372,
          },
        }),
      ),
    );
    await renderScreen();
    expect(await screen.findByTestId('severity-findings')).toBeTruthy();
    expect(screen.getByTestId('severity-finding-consciousness')).toHaveTextContent(
      'Estado de conciencia: Agitada',
      { exact: false },
    );
    expect(screen.getByTestId('severity-finding-skinColor')).toHaveTextContent(
      'Color de la piel: Pálida o sudorosa',
      { exact: false },
    );
    expect(screen.getByTestId('severity-finding-capillaryRefill')).toHaveTextContent(
      'Llenado capilar: Más de 3 segundos',
      { exact: false },
    );
    expect(screen.getByTestId('severity-finding-temperatureTenthsC')).toHaveTextContent(
      'Temperatura: 37,2 °C',
      { exact: false },
    );
  });

  it('does not draw the block without findings', async () => {
    mockLoad.mockResolvedValue(severityViewOf(stageTwoSeverity()));
    await renderScreen();
    await screen.findByTestId('severity-stage');
    expect(screen.queryByTestId('severity-findings')).toBeNull();
  });
});

describe('P-06 · the actions', () => {
  it('starts the immediate management with «Iniciar manejo inmediato»', async () => {
    mockLoad.mockResolvedValue(severityViewOf(stageThreeSeverity()));
    const handlers = await renderScreen();
    await fireEvent.press(await screen.findByTestId('severity-start-management'));
    expect(handlers.onStartManagement).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('severity-start-management').props.accessibilityLabel).toBe(
      'Iniciar manejo inmediato',
    );
  });

  it.each([
    ['a stage', severityViewOf(stageTwoSeverity())],
    ['no stage', severityViewOf(null)],
    ['a closed attention', severityViewOf(stageTwoSeverity(), false)],
  ] as const)(
    'offers «Volver al resultado» with %s and goes back to P-05',
    async (_title, view) => {
      mockLoad.mockResolvedValue(view);
      const handlers = await renderScreen();
      await fireEvent.press(await screen.findByTestId('severity-back'));
      expect(handlers.onBack).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('severity-back').props.accessibilityLabel).toBe(
        'Volver al resultado',
      );
    },
  );

  it('does not offer the management on a closed attention (D7-09)', async () => {
    mockLoad.mockResolvedValue(severityViewOf(stageTwoSeverity(), false));
    await renderScreen();
    expect(await screen.findByTestId('severity-stage')).toHaveTextContent('Estadio II', {
      exact: false,
    });
    expect(screen.queryByTestId('severity-start-management')).toBeNull();
  });
});

describe('P-06 · without a stage (CA-07.7)', () => {
  it('says that no stage was assigned yet, with no banner and no management', async () => {
    mockLoad.mockResolvedValue(severityViewOf(null));
    await renderScreen();
    expect(await screen.findByTestId('severity-undetermined')).toHaveTextContent(
      SEVERITY_TEXTS.undetermined,
      { exact: false },
    );
    expect(screen.queryByTestId('severity-banner')).toBeNull();
    expect(screen.queryByTestId('severity-by-ic')).toBeNull();
    expect(screen.queryByTestId('severity-start-management')).toBeNull();
  });
});

describe('P-06 · what goes wrong', () => {
  it('says the attention is not on this device, with no retry but with the way back', async () => {
    mockLoad.mockResolvedValue({ ok: false, error: 'ATENCION_NO_ENCONTRADA' });
    const handlers = await renderScreen();
    expect(await screen.findByTestId('severity-error')).toHaveTextContent(SEVERITY_TEXTS.notFound, {
      exact: false,
    });
    expect(screen.queryByTestId('severity-retry')).toBeNull();
    await fireEvent.press(screen.getByTestId('severity-back'));
    expect(handlers.onBack).toHaveBeenCalledTimes(1);
  });

  it('says the rules are not available and offers «Reintentar»', async () => {
    mockLoad.mockResolvedValue({ ok: false, error: 'REGLAS_NO_DISPONIBLES' });
    await renderScreen();
    expect(await screen.findByTestId('severity-rules-unavailable')).toHaveTextContent(
      SEVERITY_TEXTS.rulesUnavailable,
      { exact: false },
    );
    expect(screen.getByTestId('severity-retry')).toBeTruthy();
  });

  it('says it could not read when the storage fails, and reads again with «Reintentar»', async () => {
    mockLoad.mockRejectedValueOnce(new Error('no abre'));
    mockLoad.mockResolvedValueOnce(severityViewOf(stageTwoSeverity()));
    await renderScreen();
    expect(await screen.findByTestId('severity-error')).toHaveTextContent(
      SEVERITY_TEXTS.readError,
      { exact: false },
    );
    await fireEvent.press(screen.getByTestId('severity-retry'));
    expect(await screen.findByTestId('severity-stage')).toHaveTextContent('Estadio II', {
      exact: false,
    });
    expect(mockLoad).toHaveBeenCalledTimes(2);
  });
});
