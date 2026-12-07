/**
 * Phone number of the Hospital Padrino (HU-13, V-23, RK-06). The Fundación gives the number; the app
 * reads it from the public build variable `EXPO_PUBLIC_PADRINO_PHONE` (a phone number is not a secret)
 * so it can change without changing code. With no number, or one that is not a phone number, the app
 * has none (`null`): the header button then tells the user to look in the directory of the
 * institution (CA-13.3). Only dialing is done with it: the app never sends the number or any data to
 * the hospital (CA-13.10).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.1
 */

export type PadrinoPhone = {
  // Como se muestra al usuario: sin espacios de más.
  readonly display: string;
  // Lo que se marca: dígitos y, si lo trae, el `+` inicial.
  readonly dial: string;
};

const MIN_DIGITS = 3;
const MAX_DIGITS = 15;

// Dígitos, espacios, guiones y paréntesis; un `+` solo al inicio y, como en «(602) 331 9090», un
// paréntesis de apertura antes del primer dígito.
const PHONE_PATTERN = /^\+?\(?[0-9][0-9 ()-]*$/;

export const parsePadrinoPhone = (raw: string | undefined): PadrinoPhone | null => {
  const text = (raw ?? '').trim().replace(/\s{2,}/g, ' ');
  if (!PHONE_PATTERN.test(text)) {
    return null;
  }
  const digits = text.replace(/\D/g, '');
  if (digits.length < MIN_DIGITS || digits.length > MAX_DIGITS) {
    return null;
  }
  return { display: text, dial: `${text.startsWith('+') ? '+' : ''}${digits}` };
};

// Expo solo sustituye process.env.EXPO_PUBLIC_* cuando se accede por nombre.
export const getPadrinoPhone = (): PadrinoPhone | null =>
  parsePadrinoPhone(process.env.EXPO_PUBLIC_PADRINO_PHONE);
