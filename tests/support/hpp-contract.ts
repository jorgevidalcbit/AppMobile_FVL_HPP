/**
 * Loader of the sync contract shared with the backend
 * (`tests/fixtures/hpp-sync-contract.json`, the same file in both repositories)
 * and a SHA-256 over Node's crypto for tests that need the real digest.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import { createHash } from 'node:crypto';

import contractJson from '../fixtures/hpp-sync-contract.json';

import type {
  AttentionBody,
  BodyEvent,
  BodyMeasurement,
  BodyStart,
} from '../../src/features/offline/domain/canonical-body';

export type ContractRequest = {
  readonly cabeceras?: Readonly<Record<string, string>>;
  readonly cuerpo: unknown;
};

export type ContractResponse = {
  readonly estado: number;
  readonly cabeceras?: Readonly<Record<string, string>>;
  readonly cuerpo: unknown;
};

export type ContractCase = {
  readonly id: string;
  readonly descripcion: string;
  readonly peticion: ContractRequest;
  readonly respuesta: ContractResponse;
};

export type ContractCanonical = {
  readonly caso: string;
  readonly canonico: string;
  readonly huella: string;
};

export type Contract = {
  readonly version: number;
  readonly casos: readonly ContractCase[];
  readonly canonicos: readonly ContractCanonical[];
};

// Detalle del evento de inicio o de medición de un evento del cuerpo; falla si es de la otra clase.
export const startOf = (event: BodyEvent | undefined): BodyStart => {
  if (event?.clase !== 'HPP_INICIO') {
    throw new Error('The event is not a start event');
  }
  return event.inicio;
};

export const measurementOf = (event: BodyEvent | undefined): BodyMeasurement => {
  if (event?.clase !== 'HPP_MEDICION') {
    throw new Error('The event is not a measurement');
  }
  return event.medicion;
};

export const WILDCARD = '<cualquiera>';

export const loadContract = (): Contract => contractJson as unknown as Contract;

export const contractCase = (id: string): ContractCase => {
  const found = loadContract().casos.find((item) => item.id === id);
  if (!found) {
    throw new Error(`Contract case not found: ${id}`);
  }
  return found;
};

// `{ versionBase, atencion }` → el cuerpo que se hashea es solo `{ atencion }`.
export const hashedBodyOf = (request: ContractRequest): AttentionBody => {
  const { atencion } = request.cuerpo as { atencion: AttentionBody['atencion'] };
  return { atencion };
};

export const nodeSha256 = {
  hex: async (text: string): Promise<string> =>
    createHash('sha256').update(text, 'utf8').digest('hex'),
};
