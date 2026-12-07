/**
 * Property test (PBT-01): every identifier produced by the generator has the
 * UUID v4 shape, whatever the underlying source returns in valid form.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import { createIdGenerator, UUID_V4_PATTERN } from '../../../src/core/runtime/id-generator';

describe('UUID v4 shape', () => {
  it('holds for every v4 uuid and fails for versions other than 4', async () => {
    await fc.assert(
      fc.property(fc.uuid({ version: 4 }), (value) => {
        expect(UUID_V4_PATTERN.test(createIdGenerator(() => value).uuid())).toBe(true);
      }),
    );
    await fc.assert(
      fc.property(fc.uuid({ version: 1 }), (value) => {
        expect(UUID_V4_PATTERN.test(value)).toBe(false);
      }),
    );
  });
});
