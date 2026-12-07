/**
 * Render tests for the status notice: the message shows and the optional action and dismiss only
 * exist when they have a label and a handler (the alert role comes from the shared Notice).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { fireEvent, render, screen } from '@testing-library/react-native';

import { StatusNotice } from '../../../src/shared/ui/status-notice';
import { minHeightOf } from '../../support/tree';

jest.setTimeout(20_000);

describe('StatusNotice', () => {
  it('shows the message', async () => {
    await render(<StatusNotice message="No se pudo enviar." />);
    expect(screen.getByText('No se pudo enviar.')).toBeTruthy();
    expect(screen.getByTestId('status-notice')).toBeTruthy();
  });

  it('has no buttons without action nor dismiss', async () => {
    await render(<StatusNotice message="Aviso" />);
    expect(screen.queryByTestId('status-notice-action')).toBeNull();
    expect(screen.queryByTestId('status-notice-dismiss')).toBeNull();
  });

  it('runs the action', async () => {
    const onAction = jest.fn();
    await render(<StatusNotice message="Aviso" actionLabel="Reintentar" onAction={onAction} />);
    await fireEvent.press(screen.getByLabelText('Reintentar'));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('dismisses', async () => {
    const onDismiss = jest.fn();
    await render(
      <StatusNotice message="Aviso" dismissLabel="Cerrar aviso" onDismiss={onDismiss} />,
    );
    await fireEvent.press(screen.getByLabelText('Cerrar aviso'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('does not show an action that has a label but nothing to do', async () => {
    await render(<StatusNotice message="Aviso" actionLabel="Reintentar" />);
    expect(screen.queryByLabelText('Reintentar')).toBeNull();
  });

  it('gives its buttons a touch target of at least 48 dp', async () => {
    await render(
      <StatusNotice
        message="Aviso"
        actionLabel="Reintentar"
        onAction={jest.fn()}
        dismissLabel="Cerrar aviso"
        onDismiss={jest.fn()}
      />,
    );
    expect(minHeightOf(screen.getByTestId('status-notice-action'))).toBeGreaterThanOrEqual(48);
    expect(minHeightOf(screen.getByTestId('status-notice-dismiss'))).toBeGreaterThanOrEqual(48);
  });
});
