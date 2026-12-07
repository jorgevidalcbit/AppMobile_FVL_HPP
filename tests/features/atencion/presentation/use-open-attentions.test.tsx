/**
 * Tests for the hook that reads the open attentions of the user: it reads for a user, never for no
 * user, reads again when the list changes, and never fails the screen.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { act, renderHook, waitFor } from '@testing-library/react-native';

import type { OpenAttentionSummary } from '../../../../src/features/atencion/application/open-attentions';
import { useAttentionStore } from '../../../../src/features/atencion/presentation/attention-store';
import { useOpenAttentions } from '../../../../src/features/atencion/presentation/use-open-attentions';

const mockListOpen = jest.fn<Promise<readonly OpenAttentionSummary[]>, [string]>();

jest.mock('../../../../src/features/atencion/infrastructure/attention-services', () => ({
  getAttentionServices: () => ({ listOpen: (userId: string) => mockListOpen(userId) }),
}));

const ITEM: OpenAttentionSummary = {
  attentionId: 'a0000001-0000-4000-8000-000000000000',
  code: 'HPP-A000-0001',
  level: 'LOW',
  openedAt: 1_000,
  openedOffsetMin: -300,
};

beforeEach(() => {
  mockListOpen.mockReset();
  mockListOpen.mockResolvedValue([ITEM]);
  useAttentionStore.setState({ currentAttentionId: null, listVersion: 0 });
});

describe('useOpenAttentions', () => {
  it('reads the attentions of the user', async () => {
    const { result } = await renderHook(() => useOpenAttentions('user-1'));
    await waitFor(() => expect(result.current.attentions).toEqual([ITEM]));
    expect(mockListOpen).toHaveBeenCalledWith('user-1');
    expect(result.current.isLoading).toBe(false);
  });

  it('does not read anything without a user', async () => {
    const { result } = await renderHook(() => useOpenAttentions(null));
    expect(result.current.attentions).toEqual([]);
    expect(result.current.isLoading).toBe(false);
    expect(mockListOpen).not.toHaveBeenCalled();
  });

  it('reads again when an attention is created', async () => {
    const { result } = await renderHook(() => useOpenAttentions('user-1'));
    await waitFor(() => expect(result.current.attentions).toEqual([ITEM]));
    mockListOpen.mockResolvedValue([]);
    await act(async () => {
      useAttentionStore.getState().touchList();
    });
    await waitFor(() => expect(result.current.attentions).toEqual([]));
    expect(mockListOpen).toHaveBeenCalledTimes(2);
  });

  it('reads again when the refresh key changes', async () => {
    const { result, rerender } = await renderHook(
      ({ key }: { key: string }) => useOpenAttentions('user-1', key),
      { initialProps: { key: 'a' } },
    );
    await waitFor(() => expect(result.current.attentions).toEqual([ITEM]));
    await rerender({ key: 'b' });
    await waitFor(() => expect(mockListOpen).toHaveBeenCalledTimes(2));
  });

  it('gives an empty list, not an error, when the database cannot be read', async () => {
    mockListOpen.mockRejectedValue(new Error('no abre'));
    const { result } = await renderHook(() => useOpenAttentions('user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.attentions).toEqual([]);
  });
});
