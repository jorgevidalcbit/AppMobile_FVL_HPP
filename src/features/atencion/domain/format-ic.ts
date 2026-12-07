/**
 * Text of the shock index (IC) shown in the header: two decimals and a comma («1,10»), as a
 * clinician reads it. The text reads back to the value rounded to two decimals.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

// Rango con el que se acepta un IC; fuera de él se trata como «sin medición» en vez de mostrar un dato absurdo.
export const IC_MIN = 0;
export const IC_MAX = 10;

const IC_DECIMALS = 2;
const IC_TEXT = /^\d{1,2},\d{2}$/;

export const isValidIC = (value: number): boolean =>
  Number.isFinite(value) && value >= IC_MIN && value <= IC_MAX;

export const formatIC = (value: number): string => {
  if (!isValidIC(value)) {
    throw new RangeError(`The IC must be between ${IC_MIN} and ${IC_MAX}`);
  }
  return value.toFixed(IC_DECIMALS).replace('.', ',');
};

// Lee de nuevo el texto que produce `formatIC`; null si el texto no tiene esa forma.
export const parseIC = (text: string): number | null =>
  IC_TEXT.test(text) ? Number(text.replace(',', '.')) : null;
