/**
 * Tests of the hook that lets a screen ask for a synchronization pass (manual «Sincronizar ahora»
 * and the pass after a save) without knowing how it runs.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { renderHook } from '@testing-library/react-native';

import type { AuthServices } from '../../../../../src/features/authentication/infrastructure/auth-services';
import { useRequestSync } from '../../../../../src/features/authentication/presentation/hooks/use-request-sync';
import { fakeServices } from '../../../../support/fake-services';

const mockServices: { current: AuthServices } = { current: fakeServices() };
const mockGetAuthServices = jest.fn(() => mockServices.current);

jest.mock('../../../../../src/features/authentication/infrastructure/auth-services', () => ({
  getAuthServices: () => mockGetAuthServices(),
}));

beforeEach(() => {
  mockServices.current = fakeServices();
  mockGetAuthServices.mockClear();
  mockGetAuthServices.mockImplementation(() => mockServices.current);
});

describe('useRequestSync', () => {
  it('asks for a manual pass by default', async () => {
    const { result } = await renderHook(() => useRequestSync());
    result.current();
    expect(mockServices.current.requestSync).toHaveBeenCalledTimes(1);
    expect(mockServices.current.requestSync).toHaveBeenCalledWith('manual');
  });

  it('asks for the pass after a save when told so', async () => {
    const { result } = await renderHook(() => useRequestSync('after-save'));
    result.current();
    expect(mockServices.current.requestSync).toHaveBeenCalledWith('after-save');
  });

  it('keeps the same callback between renders', async () => {
    const { result, rerender } = await renderHook(() => useRequestSync('manual'));
    const first = result.current;
    await rerender({});
    expect(result.current).toBe(first);
  });

  it('does not fail when the session services cannot be built', async () => {
    mockGetAuthServices.mockImplementation(() => {
      throw new Error('invalid configuration');
    });
    const { result } = await renderHook(() => useRequestSync());
    expect(() => result.current()).not.toThrow();
  });

  it('does not fail when there is no active runner yet', async () => {
    mockServices.current = fakeServices({ requestSync: jest.fn(() => 'unavailable' as const) });
    const { result } = await renderHook(() => useRequestSync());
    expect(() => result.current()).not.toThrow();
    expect(mockServices.current.requestSync).toHaveBeenCalledTimes(1);
  });
});
