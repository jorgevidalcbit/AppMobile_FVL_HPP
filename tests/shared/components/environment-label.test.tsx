/**
 * Tests for the environment label: it names the environment and host in dev and qas, renders
 * nothing in prd or without valid configuration, and never captures touches.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { Environment } from '../../../src/core/config/environment';
import {
  EnvironmentLabel,
  environmentLabelText,
} from '../../../src/shared/components/environment-label';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const AWS: Environment = {
  appEnvironment: 'dev',
  apiBaseUrl: 'https://0xo9ezx080.execute-api.us-east-1.amazonaws.com/backend/dev/v1',
  hppBaseUrl: 'https://0xo9ezx080.execute-api.us-east-1.amazonaws.com/hpp/dev/v1',
};

const renderLabel = (environment?: Environment | null) =>
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <EnvironmentLabel environment={environment} />
    </SafeAreaProvider>,
  );

describe('environmentLabelText', () => {
  it('shows the environment and only the host', () => {
    expect(environmentLabelText(AWS)).toBe('DEV · 0xo9ezx080.execute-api.us-east-1.amazonaws.com');
    expect(
      environmentLabelText({
        appEnvironment: 'dev',
        apiBaseUrl: 'http://localhost:3000/backend/dev/v1',
        hppBaseUrl: 'http://localhost:3000/backend/dev/v1',
      }),
    ).toBe('DEV · localhost:3000');
  });
});

describe('EnvironmentLabel', () => {
  it('shows an announced label that does not capture touches', async () => {
    await renderLabel(AWS);
    const badge = screen.getByLabelText(
      'Ambiente DEV · 0xo9ezx080.execute-api.us-east-1.amazonaws.com',
    );
    expect(StyleSheet.flatten(badge.parent?.props.style)).toMatchObject({
      position: 'absolute',
      pointerEvents: 'none',
    });
  });

  it('is shown in qas', async () => {
    await renderLabel({
      appEnvironment: 'qas',
      apiBaseUrl: 'https://qas.example.com/backend/qas/v1',
      hppBaseUrl: 'https://qas.example.com/backend/qas/v1',
    });
    expect(screen.getByText('QAS · qas.example.com')).toBeTruthy();
  });

  it('renders nothing in prd', async () => {
    await renderLabel({
      appEnvironment: 'prd',
      apiBaseUrl: 'https://api.example.com/backend/prd/v1',
      hppBaseUrl: 'https://api.example.com/backend/prd/v1',
    });
    expect(screen.queryByText(/PRD/)).toBeNull();
  });

  it('renders nothing without a valid configuration', async () => {
    await renderLabel(null);
    expect(screen.queryByText(/·/)).toBeNull();
  });
});
