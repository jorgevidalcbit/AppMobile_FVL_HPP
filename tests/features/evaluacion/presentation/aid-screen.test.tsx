/**
 * Render tests for a consultation aid of P-06 (HU-08): the title and subtitle of each aid, its rows
 * as text read one by one (CA-08.6), the note that it only consults (CA-08.4), the provisional note of
 * the wheel, and «Volver». The aids are packaged text: they need no service and no network
 * (CA-08.5).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AidScreen } from '../../../../src/features/evaluacion/presentation/aids/aid-screen';

jest.setTimeout(30_000);

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const renderAid = async (aid: 'shock-index-wheel' | 'shock-table' | 'base-deficit') => {
  const onBack = jest.fn();
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <AidScreen aid={aid} onBack={onBack} />
    </SafeAreaProvider>,
  );
  return onBack;
};

describe('aid · shock table (RN-08.1)', () => {
  it('shows four rows, each readable as one sentence for the screen reader (CA-08.6)', async () => {
    await renderAid('shock-table');
    expect(await screen.findByText('Tabla de choque')).toBeTruthy();
    expect(screen.getByTestId('aid-subtitle')).toHaveTextContent(
      'Clasificación del choque hipovolémico por pérdida de volumen',
      { exact: false },
    );
    [1, 2, 3, 4].forEach((n) => expect(screen.getByTestId(`aid-row-${n.toString()}`)).toBeTruthy());
    expect(screen.queryByTestId('aid-row-5')).toBeNull();
    const first = screen.getByTestId('aid-row-1');
    expect(first.props.accessible).toBe(true);
    expect(first.props.accessibilityLabel).toContain('Pérdida de 10 a 15 % (500 a 1.000 mL).');
    expect(first.props.accessibilityLabel).toContain('Pulso: 60 a 90.');
  });
});

describe('aid · base deficit, «Gases arteriales» (RN-08.2)', () => {
  it('shows the four classes under the title «Gases arteriales»', async () => {
    await renderAid('base-deficit');
    expect(await screen.findByText('Gases arteriales')).toBeTruthy();
    expect(screen.getByTestId('aid-subtitle')).toHaveTextContent(
      'Clasificación del choque hipovolémico por déficit de base',
      { exact: false },
    );
    expect(screen.getByTestId('aid-row-4').props.accessibilityLabel).toBe(
      'Clase IV. Déficit de base: Mayor de 10. Choque: Severo. Transfusión: Transfusión masiva.',
    );
  });
});

describe('aid · wheel of the shock index (P06-S07)', () => {
  it('shows the four stages and says it is the provisional text version', async () => {
    await renderAid('shock-index-wheel');
    expect(await screen.findByText('Rueda del índice de choque')).toBeTruthy();
    expect(screen.getByTestId('aid-row-1').props.accessibilityLabel).toBe(
      'Estadio I. Índice de choque: Menor a 0,9.',
    );
    expect(screen.getByTestId('aid-wheel-note')).toBeTruthy();
  });

  it('does not say the provisional note on the other aids', async () => {
    await renderAid('shock-table');
    await screen.findByTestId('aid-screen');
    expect(screen.queryByTestId('aid-wheel-note')).toBeNull();
  });
});

describe('aid · read-only and back (CA-08.4, CA-08.3)', () => {
  it('says that it does not calculate or change the stage', async () => {
    await renderAid('shock-table');
    expect(await screen.findByTestId('aid-read-only-note')).toHaveTextContent(
      'Ayuda de consulta: no calcula ni cambia el estadio de la atención.',
      { exact: false },
    );
  });

  it('goes back with «Volver»', async () => {
    const onBack = await renderAid('shock-table');
    await fireEvent.press(await screen.findByTestId('aid-back'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
