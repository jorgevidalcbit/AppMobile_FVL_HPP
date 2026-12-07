/**
 * The button «Contactar Hospital Padrino» of the header (HU-13, CA-13.2 to CA-13.4, CA-13.9, CA-13.10):
 * it opens the dialer with the configured number and nothing else, it says to look in the directory
 * when there is no number, it shows the number to copy when the device cannot dial, and none of that
 * blocks the attention.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { act, renderHook } from '@testing-library/react-native';

import { parsePadrinoPhone } from '../../../../src/core/config/padrino-phone';
import {
  dialUrlOf,
  usePadrinoCall,
} from '../../../../src/features/atencion/presentation/use-padrino-call';

const PHONE = parsePadrinoPhone('+57 602 331 9090');

describe('dialUrlOf', () => {
  it('is a tel: link with only the digits and the leading plus', () => {
    expect(PHONE).not.toBeNull();
    expect(dialUrlOf(PHONE!)).toBe('tel:+576023319090');
  });
});

describe('usePadrinoCall', () => {
  it('is idle until the button is pressed', async () => {
    const { result } = await renderHook(() =>
      usePadrinoCall({ getPhone: () => PHONE, open: jest.fn() }),
    );
    expect(result.current.state).toEqual({ kind: 'idle' });
  });

  it('opens the dialer with the configured number and stays idle (CA-13.2)', async () => {
    const open = jest.fn().mockResolvedValue(undefined);
    const { result } = await renderHook(() => usePadrinoCall({ getPhone: () => PHONE, open }));
    await act(async () => {
      await result.current.call();
    });
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith('tel:+576023319090');
    expect(result.current.state).toEqual({ kind: 'idle' });
  });

  it('sends nothing but the dial link: no patient data and no attention data (CA-13.10)', async () => {
    const open = jest.fn().mockResolvedValue(undefined);
    const { result } = await renderHook(() => usePadrinoCall({ getPhone: () => PHONE, open }));
    await act(async () => {
      await result.current.call();
    });
    expect(open.mock.calls[0]).toHaveLength(1);
    expect(String(open.mock.calls[0]?.[0])).toMatch(/^tel:\+?[0-9]+$/);
  });

  it('says to look in the directory when there is no number, without trying to dial (CA-13.3)', async () => {
    const open = jest.fn();
    const { result } = await renderHook(() => usePadrinoCall({ getPhone: () => null, open }));
    await act(async () => {
      await result.current.call();
    });
    expect(open).not.toHaveBeenCalled();
    expect(result.current.state).toEqual({ kind: 'no-number' });
  });

  it('shows the number to copy when the device has no dialer (CA-13.4)', async () => {
    const open = jest.fn().mockRejectedValue(new Error('no dialer'));
    const { result } = await renderHook(() => usePadrinoCall({ getPhone: () => PHONE, open }));
    await act(async () => {
      await result.current.call();
    });
    expect(result.current.state).toEqual({ kind: 'no-dialer', display: '+57 602 331 9090' });
  });

  it('dismisses the notice, and a later press that works clears it', async () => {
    const open = jest
      .fn<Promise<void>, [string]>()
      .mockRejectedValueOnce(new Error('no dialer'))
      .mockResolvedValue(undefined);
    const { result } = await renderHook(() => usePadrinoCall({ getPhone: () => PHONE, open }));
    await act(async () => {
      await result.current.call();
    });
    expect(result.current.state.kind).toBe('no-dialer');
    await act(async () => {
      result.current.dismiss();
    });
    expect(result.current.state).toEqual({ kind: 'idle' });
    await act(async () => {
      await result.current.call();
    });
    await act(async () => {
      await result.current.call();
    });
    expect(result.current.state).toEqual({ kind: 'idle' });
  });

  it('reads the number again at each press, so a change of configuration is seen', async () => {
    let phone = PHONE;
    const open = jest.fn().mockResolvedValue(undefined);
    const { result } = await renderHook(() => usePadrinoCall({ getPhone: () => phone, open }));
    await act(async () => {
      await result.current.call();
    });
    phone = null;
    await act(async () => {
      await result.current.call();
    });
    expect(open).toHaveBeenCalledTimes(1);
    expect(result.current.state).toEqual({ kind: 'no-number' });
  });
});
