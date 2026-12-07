/**
 * Tests for the development-only log destination: it writes in development
 * and stays silent in release builds.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { consoleSink } from '../../../src/core/errors/console-sink';

const flags = globalThis as unknown as { __DEV__: boolean };

describe('consoleSink', () => {
  const original = flags.__DEV__;

  afterEach(() => {
    flags.__DEV__ = original;
    jest.restoreAllMocks();
  });

  it('writes the line in development', () => {
    flags.__DEV__ = true;
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    consoleSink('{"level":"error"}');
    expect(warn).toHaveBeenCalledWith('{"level":"error"}');
  });

  it('writes nothing in a release build', () => {
    flags.__DEV__ = false;
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    consoleSink('{"level":"error"}');
    expect(warn).not.toHaveBeenCalled();
  });
});
