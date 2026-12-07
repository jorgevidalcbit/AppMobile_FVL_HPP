/**
 * Render tests for the timeline of the protocol on P-07 (HU-12, CA-12.12, CA-12.13, CA-12.14): the
 * five milestones with their intervention marked as reached, next or pending in words, the clock
 * that is shown but never announced, the clock that stops when the attention is closed, nothing
 * before the HPP is confirmed and the link to the settings of the alerts.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { render, screen, waitFor, fireEvent } from '@testing-library/react-native';

import type { HeaderFacts } from '../../../../src/features/atencion/application/header-facts';
import { MilestoneTimeline } from '../../../../src/features/atencion/presentation/components/milestone-timeline';
import { closedAttention, openAttention } from '../../../support/header-fixtures';
import { minHeightOf } from '../../../support/tree';

jest.mock('../../../../src/features/atencion/infrastructure/attention-services', () => ({
  getAttentionServices: () => {
    throw new Error('these tests inject the facts');
  },
}));

jest.setTimeout(20_000);

const CONFIRMED_AT = 10_000_000;
const MINUTE = 60_000;
const MILESTONES = [
  { minute: 5, label: 'diagnóstico' },
  { minute: 10, label: 'manejo con medicamentos' },
  { minute: 15, label: 'traje antichoque no neumático' },
  { minute: 20, label: 'balón' },
  { minute: 30, label: 'decisión de cirugía' },
];

const factsOf = (overrides: Partial<HeaderFacts> = {}): HeaderFacts => ({
  attention: openAttention(),
  events: [],
  measurements: [],
  stage: null,
  confirmed: true,
  massive: false,
  confirmedAt: CONFIRMED_AT,
  milestones: MILESTONES,
  ...overrides,
});

const show = async (facts: HeaderFacts | null, minutesElapsed = 7, onOpenSettings?: () => void) =>
  render(
    <MilestoneTimeline
      attentionId="a-1"
      onOpenSettings={onOpenSettings}
      source={{
        load: () => Promise.resolve(facts),
        now: () => CONFIRMED_AT + minutesElapsed * MINUTE,
      }}
    />,
  );

describe('MilestoneTimeline', () => {
  it('shows nothing while it reads', async () => {
    await render(
      <MilestoneTimeline
        attentionId="a-1"
        source={{ load: () => new Promise(() => undefined), now: () => CONFIRMED_AT }}
      />,
    );
    expect(screen.queryByTestId('milestone-timeline')).toBeNull();
  });

  it('says the timeline appears when the hemorrhage is confirmed, with no clock', async () => {
    await show(factsOf({ confirmed: false, confirmedAt: null, milestones: [] }));
    await waitFor(() => expect(screen.getByTestId('timeline-empty')).toBeTruthy());
    expect(screen.queryByTestId('timeline-clock')).toBeNull();
    expect(screen.queryByTestId('timeline-points')).toBeNull();
  });

  it('shows an empty timeline when the attention cannot be read', async () => {
    await show(null);
    await waitFor(() => expect(screen.getByTestId('timeline-empty')).toBeTruthy());
  });

  it('shows the five milestones with their intervention (CA-12.12)', async () => {
    await show(factsOf());
    await waitFor(() => expect(screen.getByTestId('timeline-points')).toBeTruthy());
    for (const milestone of MILESTONES) {
      expect(screen.getByTestId(`timeline-point-${milestone.minute}`)).toHaveTextContent(
        milestone.label,
      );
    }
  });

  it('marks reached, next and pending in words, not only by color (CA-12.14)', async () => {
    await show(factsOf(), 12);
    await waitFor(() => expect(screen.getByTestId('timeline-points')).toBeTruthy());
    expect(screen.getByTestId('timeline-state-5')).toHaveTextContent('Alcanzado');
    expect(screen.getByTestId('timeline-state-10')).toHaveTextContent('Alcanzado');
    expect(screen.getByTestId('timeline-state-15')).toHaveTextContent('Próximo');
    expect(screen.getByTestId('timeline-state-20')).toHaveTextContent('Pendiente');
    expect(screen.getByTestId('timeline-state-30')).toHaveTextContent('Pendiente');
  });

  it('has nothing reached at the confirmation and the first one is next', async () => {
    await show(factsOf(), 0);
    await waitFor(() => expect(screen.getByTestId('timeline-points')).toBeTruthy());
    expect(screen.getByTestId('timeline-state-5')).toHaveTextContent('Próximo');
    expect(screen.getByTestId('timeline-state-10')).toHaveTextContent('Pendiente');
  });

  it('reads each point as one sentence with its state', async () => {
    await show(factsOf(), 12);
    await waitFor(() => expect(screen.getByTestId('timeline-points')).toBeTruthy());
    expect(screen.getByTestId('timeline-point-5').props.accessibilityLabel).toBe(
      'Minuto 5: diagnóstico. Alcanzado',
    );
    expect(screen.getByTestId('timeline-point-15').props.accessibilityLabel).toBe(
      'Minuto 15: traje antichoque no neumático. Próximo',
    );
  });

  it('shows the clock but does not announce it second by second (CA-12.14)', async () => {
    await show(factsOf(), 7);
    await waitFor(() => expect(screen.getByTestId('timeline-clock')).toBeTruthy());
    expect(screen.getByTestId('timeline-clock')).toHaveTextContent('Tiempo transcurrido 07:00');
    expect(screen.getByTestId('timeline-clock').props.accessibilityLiveRegion).toBe('none');
  });

  it('stops the clock at the closing time of a closed attention (CA-12.13)', async () => {
    const closed = { ...closedAttention(), closedAt: CONFIRMED_AT + 12 * MINUTE };
    await show(factsOf({ attention: closed }), 45);
    await waitFor(() => expect(screen.getByTestId('timeline-clock')).toBeTruthy());
    expect(screen.getByTestId('timeline-clock')).toHaveTextContent('Tiempo transcurrido 12:00');
    expect(screen.getByTestId('timeline-state-10')).toHaveTextContent('Alcanzado');
    expect(screen.getByTestId('timeline-state-15')).toHaveTextContent('Próximo');
  });

  it('opens the settings of the alerts with a target of at least 48 dp', async () => {
    const onOpenSettings = jest.fn();
    await show(factsOf(), 7, onOpenSettings);
    await waitFor(() => expect(screen.getByTestId('timeline-settings')).toBeTruthy());
    const link = screen.getByTestId('timeline-settings');
    expect(link.props.accessibilityLabel).toBe('Configurar avisos');
    expect(minHeightOf(link)).toBeGreaterThanOrEqual(48);
    await fireEvent.press(link);
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it('has no link to the settings when the screen does not offer them', async () => {
    await show(factsOf());
    await waitFor(() => expect(screen.getByTestId('milestone-timeline')).toBeTruthy());
    expect(screen.queryByTestId('timeline-settings')).toBeNull();
  });
});
