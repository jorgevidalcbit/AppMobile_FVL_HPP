/**
 * Tests for the text of the shock index: two decimals and a comma (CA-E06.4).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  formatIC,
  IC_MAX,
  IC_MIN,
  isValidIC,
  parseIC,
} from '../../../../src/features/atencion/domain/format-ic';

describe('formatIC', () => {
  it.each([
    [1.1, '1,10'],
    [1, '1,00'],
    [0, '0,00'],
    [0.9, '0,90'],
    [1.234, '1,23'],
    [1.236, '1,24'],
    [2.5, '2,50'],
    [10, '10,00'],
  ])('shows %d as «%s»', (value, expected) => {
    expect(formatIC(value)).toBe(expected);
  });

  it('always uses a comma, never a point', () => {
    expect(formatIC(1.5)).not.toContain('.');
  });

  it.each([-0.01, 10.01, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    'rejects %d: it is not a shock index',
    (value) => {
      expect(() => formatIC(value)).toThrow(RangeError);
    },
  );
});

describe('isValidIC', () => {
  it('accepts the limits of the range', () => {
    expect(IC_MIN).toBe(0);
    expect(IC_MAX).toBe(10);
    expect(isValidIC(IC_MIN)).toBe(true);
    expect(isValidIC(IC_MAX)).toBe(true);
  });

  it.each([-1, 11, Number.NaN, Number.POSITIVE_INFINITY])('rejects %d', (value) => {
    expect(isValidIC(value)).toBe(false);
  });
});

describe('parseIC', () => {
  it.each([
    ['1,10', 1.1],
    ['0,00', 0],
    ['10,00', 10],
  ])('reads «%s» as %d', (text, expected) => {
    expect(parseIC(text)).toBe(expected);
  });

  it.each(['1.10', '1,1', '1,100', '', 'abc', '1,10 ', ',10', '100,00'])(
    'does not read «%s»: it is not the text of formatIC',
    (text) => {
      expect(parseIC(text)).toBeNull();
    },
  );
});
