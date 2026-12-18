/**
 * Tests for the environment frame: in dev and qas it shows a strip with the environment and host
 * that takes its own space (the content below sees a top inset of zero, the real insets stay
 * available for windows of their own); in prd or without valid configuration it renders only its
 * children.
 *
 * @author Jorge Vidal Orozco
 * @version 2.0.0
 */

import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Environment } from '../../../src/core/config/environment';
import {
  EnvironmentFrame,
  environmentLabelText,
  useWindowInsets,
} from '../../../src/shared/components/environment-frame';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const AWS: Environment = {
  appEnvironment: 'dev',
  apiBaseUrl: 'https://0xo9ezx080.execute-api.us-east-1.amazonaws.com/backend/dev/v1',
  hppBaseUrl: 'https://0xo9ezx080.execute-api.us-east-1.amazonaws.com/hpp/dev/v1',
};

const LABEL = 'Ambiente DEV · 0xo9ezx080.execute-api.us-east-1.amazonaws.com';

// Lo que ve una pantalla dentro del marco: el inset superior del contexto y el de la ventana.
const InsetsProbe = () => {
  const safe = useSafeAreaInsets();
  const window = useWindowInsets();
  return (
    <Text testID="probe">{`safe=${safe.top} window=${window.top} bottom=${safe.bottom}`}</Text>
  );
};

const renderFrame = (environment?: Environment | null) =>
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <EnvironmentFrame environment={environment}>
        <InsetsProbe />
      </EnvironmentFrame>
    </SafeAreaProvider>,
  );

describe('environmentLabelText', () => {
  it('shows the environment and only the host', () => {
    expect(environmentLabelText(AWS)).toBe('DEV · 0xo9ezx080.execute-api.us-east-1.amazonaws.com');
  });

  it('keeps a port and drops the path and the query', () => {
    expect(
      environmentLabelText({
        ...AWS,
        apiBaseUrl: 'http://localhost:3000/api/v1?x=1',
      }),
    ).toBe('DEV · localhost:3000');
  });
});

describe('EnvironmentFrame', () => {
  it('shows an announced strip with the environment and the host', async () => {
    await renderFrame(AWS);
    expect(screen.getByLabelText(LABEL)).toBeTruthy();
    expect(screen.getByText('DEV · 0xo9ezx080.execute-api.us-east-1.amazonaws.com')).toBeTruthy();
  });

  it('takes its own space: it is a block in the layout, not a floating label', async () => {
    await renderFrame(AWS);
    const strip = StyleSheet.flatten(screen.getByLabelText(LABEL).props.style);
    expect(strip).toMatchObject({ height: 20 });
    expect(strip).not.toHaveProperty('position');
  });

  it('leaves the status bar above the strip and a top inset of zero for the screens', async () => {
    await renderFrame(AWS);
    // La ventana conserva el margen real (47) y las pantallas ven 0: la franja ya lo ocupa.
    expect(screen.getByTestId('probe').props.children).toBe('safe=0 window=47 bottom=34');
  });

  it('is shown in qas', async () => {
    await renderFrame({
      appEnvironment: 'qas',
      apiBaseUrl: 'https://qas.example.org/v1',
      hppBaseUrl: 'https://qas.example.org/hpp/v1',
    });
    expect(screen.getByLabelText('Ambiente QAS · qas.example.org')).toBeTruthy();
  });

  it('renders only its children in prd, with the real insets', async () => {
    await renderFrame({ ...AWS, appEnvironment: 'prd' });
    expect(screen.queryByLabelText(/^Ambiente/)).toBeNull();
    expect(screen.getByTestId('probe').props.children).toBe('safe=47 window=47 bottom=34');
  });

  it('renders only its children without a valid configuration', async () => {
    await renderFrame(null);
    expect(screen.queryByLabelText(/^Ambiente/)).toBeNull();
    expect(screen.getByTestId('probe').props.children).toBe('safe=47 window=47 bottom=34');
  });
});
