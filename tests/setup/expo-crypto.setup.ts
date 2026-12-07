/**
 * Global replacement of `expo-crypto` for every test file (loaded by Jest through
 * `setupFilesAfterEnv`). The native module does not exist in Node: the jest-expo mock gives empty
 * digests and the same «random» value every time, which breaks the fingerprint of the queue and
 * the identifiers. Here the digest and the random values come from Node's own `crypto`. A test that
 * needs something else mocks `expo-crypto` itself and that mock takes precedence.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

jest.mock('expo-crypto', () => {
  const nodeCrypto = jest.requireActual<typeof import('node:crypto')>('node:crypto');
  const ALGORITHMS: Readonly<Record<string, string>> = {
    'SHA-1': 'sha1',
    'SHA-256': 'sha256',
    'SHA-384': 'sha384',
    'SHA-512': 'sha512',
    MD5: 'md5',
  };
  return {
    CryptoDigestAlgorithm: {
      SHA1: 'SHA-1',
      SHA256: 'SHA-256',
      SHA384: 'SHA-384',
      SHA512: 'SHA-512',
      MD5: 'MD5',
    },
    CryptoEncoding: { HEX: 'hex', BASE64: 'base64' },
    digestStringAsync: async (algorithm: string, data: string): Promise<string> =>
      nodeCrypto
        .createHash(ALGORITHMS[algorithm] ?? 'sha256')
        .update(data, 'utf8')
        .digest('hex'),
    randomUUID: (): string => nodeCrypto.randomUUID(),
    getRandomBytes: (size: number): Uint8Array => new Uint8Array(nodeCrypto.randomBytes(size)),
    getRandomBytesAsync: async (size: number): Promise<Uint8Array> =>
      new Uint8Array(nodeCrypto.randomBytes(size)),
  };
});

export {};
