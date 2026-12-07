/**
 * Tests for the secure store adapter: every call must use the
 * THIS_DEVICE_ONLY accessibility so values never travel in backups, and the
 * strict variant (database key) must be readable only while unlocked.
 *
 * @author Juan David Romero
 * @version 1.0.0
 */

import * as SecureStore from 'expo-secure-store';

import { createAppError } from '../../../src/core/errors/app-error';
import { secureStorage, strictSecureStorage } from '../../../src/core/storage/secure-storage';

jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'after-first-unlock-this-device-only',
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'when-unlocked-this-device-only',
  getItemAsync: jest.fn(async () => 'stored'),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

const OPTIONS = { keychainAccessible: 'after-first-unlock-this-device-only' };

describe('secureStorage', () => {
  it.each([
    ['getItem', () => secureStorage.getItem('k'), SecureStore.getItemAsync],
    ['setItem', () => secureStorage.setItem('k', 'v'), SecureStore.setItemAsync],
    ['deleteItem', () => secureStorage.deleteItem('k'), SecureStore.deleteItemAsync],
  ] as const)('reports a native %s failure as a storage AppError', async (_name, run, native) => {
    jest.mocked(native).mockRejectedValueOnce(new Error('errSecInteractionNotAllowed'));
    await expect(run()).rejects.toMatchObject({ code: 'storage' });
  });

  it('keeps an AppError raised by the native layer as is', async () => {
    jest
      .mocked(SecureStore.getItemAsync)
      .mockRejectedValueOnce(createAppError('network', 'unexpected'));
    await expect(secureStorage.getItem('k')).rejects.toMatchObject({ code: 'network' });
  });

  it('reads with the device-only option', async () => {
    expect(await secureStorage.getItem('k')).toBe('stored');
    expect(SecureStore.getItemAsync).toHaveBeenCalledWith('k', OPTIONS);
  });

  it('writes with the device-only option', async () => {
    await secureStorage.setItem('k', 'v');
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('k', 'v', OPTIONS);
  });

  it('deletes with the device-only option', async () => {
    await secureStorage.deleteItem('k');
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('k', OPTIONS);
  });

  it('uses the unlocked-only option in the strict variant', async () => {
    const strict = { keychainAccessible: 'when-unlocked-this-device-only' };
    await strictSecureStorage.getItem('k');
    await strictSecureStorage.setItem('k', 'v');
    await strictSecureStorage.deleteItem('k');
    expect(SecureStore.getItemAsync).toHaveBeenLastCalledWith('k', strict);
    expect(SecureStore.setItemAsync).toHaveBeenLastCalledWith('k', 'v', strict);
    expect(SecureStore.deleteItemAsync).toHaveBeenLastCalledWith('k', strict);
  });
});
