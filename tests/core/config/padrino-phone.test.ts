/**
 * Tests for the phone number of the Hospital Padrino (HU-13, V-23, RK-06): it comes from the public
 * build variable, a number that is not a phone number is no number (so the app asks to look in the
 * directory of the institution, CA-13.3), and what is dialed has only digits and the leading `+`.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { getPadrinoPhone, parsePadrinoPhone } from '../../../src/core/config/padrino-phone';

describe('parsePadrinoPhone', () => {
  it.each([
    ['6023319090', '6023319090', '6023319090'],
    ['602 331 9090', '602 331 9090', '6023319090'],
    ['(602) 331-9090', '(602) 331-9090', '6023319090'],
    ['+57 602 331 9090', '+57 602 331 9090', '+576023319090'],
    ['  +57   602 331 9090  ', '+57 602 331 9090', '+576023319090'],
    ['123', '123', '123'],
  ])('accepts %j', (raw, display, dial) => {
    expect(parsePadrinoPhone(raw)).toEqual({ display, dial });
  });

  it.each([
    ['undefined', undefined],
    ['an empty text', ''],
    ['only spaces', '   '],
    ['letters', 'hospital'],
    ['digits with letters', '602abc9090'],
    ['a plus in the middle', '602+3319090'],
    ['a plus alone', '+'],
    ['too few digits', '12'],
    ['too many digits', '1234567890123456'],
    ['a leading hyphen', '-6023319090'],
    ['a url scheme', 'tel:6023319090'],
    ['a semicolon (a dial string with extra digits)', '6023319090;1234'],
    ['a hash', '6023319090#'],
    ['an asterisk (a USSD code)', '*123#'],
  ])('is no number for %s', (_name, raw) => {
    expect(parsePadrinoPhone(raw)).toBeNull();
  });

  it('dials only digits and the leading plus, whatever the separators', () => {
    const phone = parsePadrinoPhone('+57 (602) 331-90 90');
    expect(phone?.dial).toMatch(/^\+?[0-9]+$/);
  });
});

describe('getPadrinoPhone', () => {
  const original = process.env.EXPO_PUBLIC_PADRINO_PHONE;

  afterEach(() => {
    if (original === undefined) {
      delete process.env.EXPO_PUBLIC_PADRINO_PHONE;
    } else {
      process.env.EXPO_PUBLIC_PADRINO_PHONE = original;
    }
  });

  it('has no number when the variable is not set', () => {
    delete process.env.EXPO_PUBLIC_PADRINO_PHONE;
    expect(getPadrinoPhone()).toBeNull();
  });

  it('reads the number of the variable', () => {
    process.env.EXPO_PUBLIC_PADRINO_PHONE = '602 331 9090';
    expect(getPadrinoPhone()).toEqual({ display: '602 331 9090', dial: '6023319090' });
  });

  it('has no number when the variable is not a phone number', () => {
    process.env.EXPO_PUBLIC_PADRINO_PHONE = 'por definir';
    expect(getPadrinoPhone()).toBeNull();
  });
});
