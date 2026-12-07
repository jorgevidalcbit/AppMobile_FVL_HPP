/**
 * Attention code shown to the clinician (`HPP-XXXX-XXXX`). It is derived from
 * the attention id, never stored, and carries no identity of the patient.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (value: string): boolean => UUID_PATTERN.test(value);

export const attentionCodeOf = (attentionId: string): string => {
  if (!isUuid(attentionId)) {
    throw new TypeError('The attention id must be a UUID');
  }
  const hex = attentionId.replaceAll('-', '').slice(0, 8).toUpperCase();
  return `HPP-${hex.slice(0, 4)}-${hex.slice(4)}`;
};

export const ATTENTION_CODE_PATTERN = /^HPP-[0-9A-F]{4}-[0-9A-F]{4}$/;
