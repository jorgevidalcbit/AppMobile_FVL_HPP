/**
 * Hash port: SHA-256 of a text in lowercase hexadecimal. It identifies the
 * canonical body of an attention (fingerprint), not a secret.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';

export type Sha256 = {
  readonly hex: (text: string) => Promise<string>;
};

const HEX_PATTERN = /^[0-9a-f]{64}$/;

export const isSha256Hex = (value: string): boolean => HEX_PATTERN.test(value);

export const createSha256 = (
  digest: (text: string) => Promise<string> = (text) =>
    digestStringAsync(CryptoDigestAlgorithm.SHA256, text),
): Sha256 => ({
  hex: async (text) => (await digest(text)).toLowerCase(),
});
