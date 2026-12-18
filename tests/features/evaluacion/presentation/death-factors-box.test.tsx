/**
 * Render tests for the notice «Probabilidad de muerte» (HUHPP_007): the title as a header, the
 * opening sentence and the seven factors, legible and with rows of at least 48 dp, with nothing
 * marked or calculated; and no box without factors.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import {
  DEATH_FACTOR_IDS,
  readDeathFactors,
} from '../../../../src/features/atencion/application/death-factors';
import { DeathFactorsBox } from '../../../../src/features/evaluacion/presentation/diagnosis/death-factors-box';
import { DEATH_FACTOR_LABELS } from '../../../../src/features/evaluacion/presentation/diagnosis/death-factors-texts';

describe('DeathFactorsBox (HUHPP_007)', () => {
  it('shows the title as a header, the opening sentence and the seven factors', async () => {
    await render(<DeathFactorsBox factors={readDeathFactors()} />);
    expect(screen.getByRole('header')).toHaveTextContent('Probabilidad de muerte');
    expect(screen.getByTestId('death-factors-reminder')).toHaveTextContent(
      'Recuerde revisar la Probabilidad de muerte',
    );
    DEATH_FACTOR_IDS.forEach((id) =>
      expect(screen.getByTestId(`death-factor-${id}-label`)).toHaveTextContent(
        DEATH_FACTOR_LABELS[id],
      ),
    );
  });

  it('reads each factor as one element of at least 48 dp for the screen reader', async () => {
    await render(<DeathFactorsBox factors={readDeathFactors()} />);
    DEATH_FACTOR_IDS.forEach((id) => {
      const row = screen.getByTestId(`death-factor-${id}`);
      expect(row.props.accessible).toBe(true);
      expect(StyleSheet.flatten(row.props.style).minHeight).toBeGreaterThanOrEqual(48);
    });
  });

  it('uses the test id it is given, so P-06 can tell its own box', async () => {
    await render(<DeathFactorsBox factors={readDeathFactors()} testID="severity-death-factors" />);
    expect(screen.getByTestId('severity-death-factors')).toBeTruthy();
    expect(screen.getByTestId('severity-death-factors-reminder')).toBeTruthy();
  });

  it('draws nothing without factors', async () => {
    await render(<DeathFactorsBox factors={[]} />);
    expect(screen.queryByTestId('death-factors')).toBeNull();
  });
});
