/**
 * Tests for the draft of P-03: reading the typed text (whole numbers and one-decimal numbers with a
 * comma or a point, D3-10) and the complete-draft guard (VAL-06).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import {
  EMPTY_DRAFT,
  formatTenths,
  isCompleteDraft,
  readTenths,
  readWholeNumber,
} from '../../../../src/features/atencion/domain';
import { completeDraft, minimalDraft } from '../../../support/measurement-fixtures';

describe('readWholeNumber', () => {
  it.each([
    ['0', 0],
    ['600', 600],
    [' 110 ', 110],
    ['007', 7],
  ])('reads «%s» as %d', (text, value) => {
    expect(readWholeNumber(text)).toEqual({ kind: 'ok', value });
  });

  it.each(['', '   '])('reads «%s» as empty', (text) => {
    expect(readWholeNumber(text)).toEqual({ kind: 'empty' });
  });

  it.each(['1,5', '1.5', '-3', '+3', 'abc', '1e3', '12a', '1 000', '12345678901'])(
    "rejects «%s» (SYS-01 is the engine's business; here it is not a whole number)",
    (text) => {
      expect(readWholeNumber(text)).toEqual({ kind: 'invalid' });
    },
  );
});

describe('readTenths', () => {
  it.each([
    ['36,7', 367],
    ['36.7', 367],
    ['36', 360],
    ['0,5', 5],
    [' 9,5 ', 95],
    ['45', 450],
  ])('reads «%s» as %d tenths', (text, tenths) => {
    expect(readTenths(text)).toEqual({ kind: 'ok', value: tenths });
  });

  it.each(['', ' '])('reads «%s» as empty', (text) => {
    expect(readTenths(text)).toEqual({ kind: 'empty' });
  });

  it.each(['36,75', '36,', ',5', '-1', 'x', '3,6,1', '36..7', '123456789'])(
    'rejects «%s»',
    (text) => {
      expect(readTenths(text)).toEqual({ kind: 'invalid' });
    },
  );
});

describe('formatTenths', () => {
  it.each([
    [367, '36,7'],
    [360, '36,0'],
    [5, '0,5'],
    [95, '9,5'],
    [450, '45,0'],
  ])('writes %d tenths as «%s»', (tenths, text) => {
    expect(formatTenths(tenths)).toBe(text);
  });

  it('can write a point for the contract and the audit', () => {
    expect(formatTenths(367, '.')).toBe('36.7');
  });
});

describe('P31: what is written is read back', () => {
  it('a whole number reads back from its text', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 99_999_999 }), (value) => {
        expect(readWholeNumber(value.toString())).toEqual({ kind: 'ok', value });
      }),
    );
  });

  it('tenths read back from their text with a comma and with a point', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 9_999_999 }), (tenths) => {
        expect(readTenths(formatTenths(tenths, ','))).toEqual({ kind: 'ok', value: tenths });
        expect(readTenths(formatTenths(tenths, '.'))).toEqual({ kind: 'ok', value: tenths });
      }),
    );
  });
});

describe('isCompleteDraft', () => {
  it('needs the five required fields (VAL-06) and nothing else', () => {
    expect(isCompleteDraft(EMPTY_DRAFT)).toBe(false);
    expect(isCompleteDraft(completeDraft())).toBe(true);
    expect(isCompleteDraft(minimalDraft())).toBe(true);
  });

  it.each(['bleedingMl', 'bleedingTime', 'systolic', 'diastolic', 'heartRate'] as const)(
    'is incomplete without %s',
    (field) => {
      expect(isCompleteDraft({ ...completeDraft(), [field]: null })).toBe(false);
    },
  );

  it('does not need the optional ones', () => {
    expect(isCompleteDraft({ ...completeDraft(), method: null, temperatureTenthsC: null })).toBe(
      true,
    );
  });

  it('accepts a zero volume: no bleeding is data, not a missing value', () => {
    expect(isCompleteDraft(completeDraft({ bleedingMl: 0 }))).toBe(true);
  });
});
