/**
 * Property tests (PBT-01) for the attention code: always `HPP-XXXX-XXXX`,
 * the same for the same id, and built only from the id (no identity).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import {
  ATTENTION_CODE_PATTERN,
  attentionCodeOf,
  isUuid,
} from '../../../../src/features/atencion/domain/attention-code';

describe('attentionCodeOf', () => {
  it('has the expected shape for every uuid', async () => {
    await fc.assert(
      fc.property(fc.uuid({ version: 4 }), (id) => {
        expect(ATTENTION_CODE_PATTERN.test(attentionCodeOf(id))).toBe(true);
      }),
    );
  });

  it('is deterministic: the same uuid gives the same code, in any letter case', async () => {
    await fc.assert(
      fc.property(fc.uuid({ version: 4 }), (id) => {
        expect(attentionCodeOf(id)).toBe(attentionCodeOf(id));
        expect(attentionCodeOf(id.toUpperCase())).toBe(attentionCodeOf(id.toLowerCase()));
      }),
    );
  });

  it('uses only the first eight hexadecimal digits of the id', async () => {
    await fc.assert(
      fc.property(fc.uuid({ version: 4 }), fc.uuid({ version: 4 }), (first, second) => {
        const spliced = `${first.slice(0, 8)}${second.slice(8)}`;
        expect(attentionCodeOf(spliced)).toBe(attentionCodeOf(first));
      }),
    );
  });

  it('rejects anything that is not a uuid', async () => {
    await fc.assert(
      fc.property(
        fc.string({ maxLength: 30 }).filter((value) => !isUuid(value)),
        (value) => {
          expect(() => attentionCodeOf(value)).toThrow(TypeError);
        },
      ),
    );
  });
});
