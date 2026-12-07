/**
 * Identifier port: UUID v4 generated on the device, so a record can be created
 * and referenced offline without asking the server for an id.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { randomUUID } from 'expo-crypto';

export type IdGenerator = {
  readonly uuid: () => string;
};

export const UUID_V4_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export const createIdGenerator = (generate: () => string = randomUUID): IdGenerator => ({
  uuid: generate,
});
