/**
 * Render tests for the persistent header P-00 with synthetic views: what it shows with the data of
 * this unit, how its slots fill when the later stories bring data, the compact mode with enlarged
 * text or a short screen, and what it tells the screen reader (CA-E06.1 to CA-E06.7).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { fireEvent, render, screen } from '@testing-library/react-native';

import { buildHeader, type HeaderView } from '../../../../src/features/atencion/domain';
import { AttentionHeader } from '../../../../src/features/atencion/presentation/components/attention-header';
import {
  Stopwatch,
  formatElapsed,
} from '../../../../src/features/atencion/presentation/components/stopwatch';
import {
  closedAttention,
  decisionEvent,
  measurementEvent,
  openAttention,
  startEvent,
  T0,
} from '../../../support/header-fixtures';
import { minHeightOf } from '../../../support/tree';

jest.setTimeout(20_000);

const NOW = T0 + 12 * 60_000;
const NORMAL = { fontScale: 1, height: 800 };

const viewOf = (
  events: Parameters<typeof buildHeader>[0]['events'],
  overrides: Partial<Parameters<typeof buildHeader>[0]> = {},
): HeaderView =>
  buildHeader({ attention: openAttention(), events, syncState: 'saved', now: NOW, ...overrides });

const FULL_EVENTS = [
  startEvent('MEDIUM_HIGH'),
  measurementEvent({ ic: 1.1, volumeMl: 650 }),
  decisionEvent({ at: T0 + 120_000, stage: 2, massive: true }),
];

describe('AttentionHeader with the data of this unit', () => {
  it('shows the level, the code and the sync state (CA-E06.1)', async () => {
    await render(<AttentionHeader view={viewOf([startEvent('LOW')])} {...NORMAL} />);
    expect(screen.getByTestId('header-level')).toHaveTextContent('Hospital de baja complejidad', {
      exact: false,
    });
    expect(screen.getByTestId('header-code')).toHaveTextContent('HPP-A000-0001', { exact: false });
    expect(screen.getByTestId('sync-state-badge-saved')).toBeTruthy();
    expect(screen.getByText('Guardado en este equipo')).toBeTruthy();
  });

  it('says the level of a medium or high complexity hospital', async () => {
    await render(<AttentionHeader view={viewOf([startEvent('MEDIUM_HIGH')])} {...NORMAL} />);
    expect(screen.getByTestId('header-level')).toHaveTextContent(
      'Hospital de mediana / alta complejidad',
      { exact: false },
    );
  });

  it('has no IC, volume, stage, stopwatch, massive mark nor actions without data (CA-E06.2)', async () => {
    await render(<AttentionHeader view={viewOf([startEvent()])} {...NORMAL} />);
    for (const id of [
      'header-measurements',
      'header-ic',
      'header-volume',
      'header-stage',
      'header-stopwatch',
      'header-massive',
      'header-actions',
      'header-next-milestone',
    ]) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
  });

  it('names the code in the accessibility label, with no patient identity anywhere', async () => {
    await render(<AttentionHeader view={viewOf([startEvent()])} {...NORMAL} />);
    expect(screen.getByTestId('header-code').props.accessibilityLabel).toBe(
      'Código de atención HPP-A000-0001',
    );
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/nombre|documento|tel[eé]fono|paciente/i);
  });

  it.each(['saved', 'pending', 'synced', 'error', 'conflict'] as const)(
    'shows the badge of the %s state',
    async (syncState) => {
      await render(<AttentionHeader view={viewOf([startEvent()], { syncState })} {...NORMAL} />);
      expect(screen.getByTestId(`sync-state-badge-${syncState}`)).toBeTruthy();
    },
  );

  it('offers the retry only when the sync state is an error and a handler exists', async () => {
    const onRetry = jest.fn();
    await render(
      <AttentionHeader
        view={viewOf([startEvent()], { syncState: 'error' })}
        onRetry={onRetry}
        {...NORMAL}
      />,
    );
    await fireEvent.press(screen.getByTestId('sync-state-badge-error'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe('AttentionHeader with synthetic data of the later stories', () => {
  it('shows the IC with two decimals and a comma, and the volume (CA-E06.2, CA-E06.4)', async () => {
    await render(<AttentionHeader view={viewOf(FULL_EVENTS)} {...NORMAL} />);
    expect(screen.getByTestId('header-ic')).toHaveTextContent('IC1,10', { exact: false });
    expect(screen.getByTestId('header-ic').props.accessibilityLabel).toBe('Índice de choque 1,10');
    expect(screen.getByTestId('header-volume')).toHaveTextContent('Volumen650 mL', {
      exact: false,
    });
    expect(screen.getByTestId('header-volume').props.accessibilityLabel).toBe(
      'Volumen 650 mililitros',
    );
  });

  it('shows only the volume when there is no IC', async () => {
    const view = viewOf([startEvent(), measurementEvent({ ic: null, volumeMl: 300 })]);
    await render(<AttentionHeader view={view} {...NORMAL} />);
    expect(screen.queryByTestId('header-ic')).toBeNull();
    expect(screen.getByTestId('header-volume')).toBeTruthy();
  });

  it('shows the stage with text, announced as text (CA-E06.6)', async () => {
    await render(<AttentionHeader view={viewOf(FULL_EVENTS)} {...NORMAL} />);
    expect(screen.getByTestId('header-stage')).toHaveTextContent('Estadio II', { exact: false });
    expect(screen.getByTestId('header-stage').props.accessibilityLabel).toBe('Estadio II');
  });

  it.each([
    [1, 'Estadio I'],
    [2, 'Estadio II'],
    [3, 'Estadio III'],
  ] as const)('says stage %i as «%s»', async (stage, text) => {
    const view = viewOf([startEvent(), decisionEvent({ stage })]);
    await render(<AttentionHeader view={view} {...NORMAL} />);
    expect(screen.getByText(text)).toBeTruthy();
  });

  it('shows the massive hemorrhage banner as an alert', async () => {
    await render(<AttentionHeader view={viewOf(FULL_EVENTS)} {...NORMAL} />);
    const banner = screen.getByTestId('header-massive');
    expect(banner.props.accessibilityRole).toBe('alert');
    expect(banner.props.accessibilityLabel).toBe('Hemorragia masiva');
  });

  it('shows the three actions with a confirmed HPP, each with its testID (CA-E06.3)', async () => {
    const onAction = jest.fn();
    await render(<AttentionHeader view={viewOf(FULL_EVENTS)} onAction={onAction} {...NORMAL} />);
    expect(screen.getByLabelText('Reevaluar')).toBeTruthy();
    expect(screen.getByLabelText('Historial')).toBeTruthy();
    expect(screen.getByLabelText('Contactar Hospital Padrino')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('header-action-history'));
    expect(onAction).toHaveBeenCalledWith('history');
  });

  it('shows the stopwatch and the next milestone', async () => {
    const view = viewOf(FULL_EVENTS, { milestones: [{ minute: 30, label: 'Reevaluación' }] });
    await render(<AttentionHeader view={view} {...NORMAL} />);
    expect(screen.getByTestId('header-stopwatch-clock')).toHaveTextContent('10:00', {
      exact: false,
    });
    expect(screen.getByTestId('header-next-milestone')).toHaveTextContent(
      'Próximo hito: Reevaluación (minuto 30)',
      { exact: false },
    );
  });
});

describe('AttentionHeader closed attention (CA-E06.5)', () => {
  it('disappears when the attention is closed', async () => {
    const view = viewOf(FULL_EVENTS, { attention: closedAttention() });
    expect(view.closed).toBe(true);
    await render(<AttentionHeader view={view} {...NORMAL} />);
    expect(screen.queryByTestId('attention-header')).toBeNull();
    expect(screen.queryByTestId('header-level')).toBeNull();
    expect(screen.toJSON()).toBeNull();
  });
});

describe('AttentionHeader compact mode (CA-E06.7)', () => {
  it.each([
    ['enlarged text', { fontScale: 1.5, height: 800 }],
    ['a short screen', { fontScale: 1, height: 600 }],
  ])('uses one line with %s', async (_label, metrics) => {
    await render(<AttentionHeader view={viewOf(FULL_EVENTS)} {...metrics} />);
    expect(screen.getByTestId('attention-header-compact')).toBeTruthy();
    expect(screen.queryByTestId('attention-header')).toBeNull();
    expect(screen.getByTestId('header-level')).toBeTruthy();
    expect(screen.getByTestId('header-stage')).toBeTruthy();
    expect(screen.getByTestId('header-stopwatch-clock')).toBeTruthy();
    expect(screen.getByLabelText('Ver más')).toBeTruthy();
  });

  it('leaves the rest behind «Ver más»', async () => {
    await render(<AttentionHeader view={viewOf(FULL_EVENTS)} fontScale={1.5} height={800} />);
    for (const id of [
      'header-code',
      'header-ic',
      'header-volume',
      'header-massive',
      'header-actions',
    ]) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
    expect(screen.queryByTestId('sync-state-badge-saved')).toBeNull();
  });

  it('shows the rest when «Ver más» is pressed and hides it with «Ver menos»', async () => {
    await render(<AttentionHeader view={viewOf(FULL_EVENTS)} fontScale={1.5} height={800} />);
    await fireEvent.press(screen.getByTestId('header-see-more'));
    for (const id of [
      'header-code',
      'header-ic',
      'header-volume',
      'header-massive',
      'header-actions',
    ]) {
      expect(screen.getByTestId(id)).toBeTruthy();
    }
    expect(screen.getByTestId('sync-state-badge-saved')).toBeTruthy();
    expect(screen.getByLabelText('Ver menos')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('header-see-more'));
    expect(screen.queryByTestId('header-code')).toBeNull();
    expect(screen.getByLabelText('Ver más')).toBeTruthy();
  });

  it('keeps the next milestone behind «Ver más», shown once, without a second clock', async () => {
    const view = viewOf(FULL_EVENTS, { milestones: [{ minute: 30, label: 'Reevaluación' }] });
    await render(<AttentionHeader view={view} fontScale={1.5} height={800} />);
    expect(screen.queryByTestId('header-next-milestone')).toBeNull();
    await fireEvent.press(screen.getByTestId('header-see-more'));
    expect(screen.getAllByTestId('header-next-milestone')).toHaveLength(1);
    expect(screen.getAllByTestId('header-stopwatch-clock')).toHaveLength(1);
  });

  it.each([
    [1.3, 640],
    [1, 640],
    [1.3, 900],
  ])('stays in normal mode at the limit (font scale %d, height %d)', async (fontScale, height) => {
    await render(
      <AttentionHeader view={viewOf(FULL_EVENTS)} fontScale={fontScale} height={height} />,
    );
    expect(screen.getByTestId('attention-header')).toBeTruthy();
    expect(screen.queryByTestId('header-see-more')).toBeNull();
  });

  it('has a «Ver más» button of at least 48 dp', async () => {
    await render(<AttentionHeader view={viewOf([startEvent()])} fontScale={2} height={800} />);
    expect(minHeightOf(screen.getByTestId('header-see-more'))).toBeGreaterThanOrEqual(48);
  });
});

describe('Stopwatch announcements (CA-E06.6)', () => {
  const stopwatch = (elapsedMs: number) => ({ startedAt: T0, elapsedMs });
  const milestone10 = { minute: 10, label: 'Primera reevaluación' };
  const milestone30 = { minute: 30, label: 'Segunda reevaluación' };

  it('formats the clock as mm:ss and h:mm:ss after the hour', () => {
    expect(formatElapsed(0)).toBe('00:00');
    expect(formatElapsed(59_999)).toBe('00:59');
    expect(formatElapsed(61_000)).toBe('01:01');
    expect(formatElapsed(60 * 60_000)).toBe('1:00:00');
    expect(formatElapsed(3_725_000)).toBe('1:02:05');
    expect(formatElapsed(-5)).toBe('00:00');
  });

  it('does not make the screen reader read the clock: it has a fixed name and no live region', async () => {
    await render(<Stopwatch stopwatch={stopwatch(5_000)} nextMilestone={milestone10} />);
    const clock = screen.getByTestId('header-stopwatch-clock');
    expect(clock.props.accessibilityLabel).toBe('Cronómetro de la atención');
    expect(clock.props.accessibilityLiveRegion).toBe('none');
  });

  it('keeps the same name while the clock changes every second', async () => {
    const { rerender } = await render(
      <Stopwatch stopwatch={stopwatch(5_000)} nextMilestone={milestone10} />,
    );
    await rerender(<Stopwatch stopwatch={stopwatch(6_000)} nextMilestone={milestone10} />);
    expect(screen.getByTestId('header-stopwatch-clock')).toHaveTextContent('00:06', {
      exact: false,
    });
    expect(screen.getByTestId('header-stopwatch-clock').props.accessibilityLabel).toBe(
      'Cronómetro de la atención',
    );
    expect(screen.queryByTestId('header-milestone-reached')).toBeNull();
  });

  it('announces a milestone once, when the next milestone moves on', async () => {
    const { rerender } = await render(
      <Stopwatch stopwatch={stopwatch(9_000)} nextMilestone={milestone10} />,
    );
    expect(screen.queryByTestId('header-milestone-reached')).toBeNull();
    await rerender(<Stopwatch stopwatch={stopwatch(10 * 60_000)} nextMilestone={milestone30} />);
    const announcement = screen.getByTestId('header-milestone-reached');
    expect(announcement).toHaveTextContent('Hito alcanzado: Primera reevaluación', {
      exact: false,
    });
    expect(announcement.props.accessibilityLiveRegion).toBe('polite');
    expect(screen.getByTestId('header-next-milestone')).toHaveTextContent('Segunda reevaluación', {
      exact: false,
    });
  });

  it('does not announce again while the same milestone is still the next one', async () => {
    const { rerender } = await render(
      <Stopwatch stopwatch={stopwatch(10 * 60_000)} nextMilestone={milestone30} />,
    );
    await rerender(
      <Stopwatch stopwatch={stopwatch(10 * 60_000 + 1_000)} nextMilestone={milestone30} />,
    );
    expect(screen.queryByTestId('header-milestone-reached')).toBeNull();
  });

  it('announces the last milestone when none is left', async () => {
    const { rerender } = await render(
      <Stopwatch stopwatch={stopwatch(29 * 60_000)} nextMilestone={milestone30} />,
    );
    await rerender(<Stopwatch stopwatch={stopwatch(30 * 60_000)} nextMilestone={null} />);
    expect(screen.getByTestId('header-milestone-reached')).toHaveTextContent(
      'Hito alcanzado: Segunda reevaluación',
      { exact: false },
    );
    expect(screen.queryByTestId('header-next-milestone')).toBeNull();
  });
});
