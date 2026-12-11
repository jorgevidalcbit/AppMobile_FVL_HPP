/**
 * Shared set-up of the tests of the clinical flow service (HU-03, HU-04): an attention service, a
 * patient data service and the clinical flow service over the SQLite double and the test queue, with
 * a clock the test moves by hand and an engine that can be switched off.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { MotorState } from '../../src/core/motor';
import { createSha256 } from '../../src/core/runtime';
import { createClock } from '../../src/core/runtime/clock';
import { createAttentionService } from '../../src/features/atencion/application/attention-service';
import { createClinicalFlowService } from '../../src/features/atencion/application/clinical-flow-service';
import { createPatientDataService } from '../../src/features/atencion/application/patient-data-service';
import type { ChangeRecorder } from '../../src/features/atencion/application/ports';
import {
  createChangePreparer,
  createUpdatePreparer,
} from '../../src/features/atencion/infrastructure/attention-change';
import { createSqliteAttentionRepository } from '../../src/features/atencion/infrastructure/sqlite-attention-repository';
import { PORT } from '../core/motor/support';
import { createTestOffline } from './offline-fakes';
import { createSqliteDouble } from './sqlite-double';

// 03:15 UTC del 4 de diciembre es 22:15 del 3 de diciembre en Colombia.
export const OPENED = Date.UTC(2026, 11, 4, 3, 15);
export const OFFSET = -300;
export const USER = 'user-1';
export const READY: MotorState = { status: 'ready', motor: PORT };
export const UNAVAILABLE: MotorState = { status: 'unavailable', problems: ['sin reglas'] };

export const uuidSource = (): (() => string) => {
  let next = 0;
  return () => {
    next += 1;
    return `${next.toString(16).padStart(8, '0')}-0000-4000-8000-000000000000`;
  };
};

export const hasher = createSha256();

export type Options = {
  readonly motor?: () => MotorState;
  readonly recordFails?: boolean;
  readonly control?: { failMeasurementInsert: boolean };
};

export const setup = (options: Options = {}) => {
  const control = options.control ?? { failMeasurementInsert: false };
  const double = createSqliteDouble({
    failOn: (sql) => control.failMeasurementInsert && /INSERT INTO event_measurement/.test(sql),
    failMessage: 'database or disk is full',
  });
  const offline = createTestOffline({ double });
  const repository = createSqliteAttentionRepository();
  const ids = { uuid: uuidSource() };
  const clockState = { now: OPENED };
  const clock = createClock(
    () => clockState.now,
    () => OFFSET,
  );
  const recordChange: ChangeRecorder = async (tx, change) => {
    if (options.recordFails) {
      throw new Error('falla al encolar');
    }
    return offline.services.recordChange(tx, change);
  };
  const attentions = createAttentionService({
    unitOfWork: offline.services.unitOfWork,
    repository,
    prepareChange: createChangePreparer(hasher),
    recordChange: offline.services.recordChange,
    ids,
    clock,
  });
  const patientData = createPatientDataService({
    unitOfWork: offline.services.unitOfWork,
    repository,
    reader: offline.services.reader,
    prepareUpdate: createUpdatePreparer(hasher),
    recordChange: offline.services.recordChange,
    ids,
    clock,
  });
  const flow = createClinicalFlowService({
    unitOfWork: offline.services.unitOfWork,
    repository,
    reader: offline.services.reader,
    prepareUpdate: createUpdatePreparer(hasher),
    recordChange,
    ids,
    clock,
    motor: options.motor ?? (() => READY),
  });
  const database = () => offline.services.readDatabase();
  const count = async (table: string): Promise<number> =>
    (await (await database()).first<{ total: number }>(`SELECT COUNT(*) AS total FROM ${table}`))
      ?.total ?? -1;
  // Atención abierta con la fecha de nacimiento y el peso de la paciente (lo que pide HU-03).
  const startWithPatient = async (
    level: 'LOW' | 'MEDIUM_HIGH' = 'LOW',
    weightTenthsKg: number | null = 655,
  ): Promise<string> => {
    const result = await attentions.start({ level, userId: USER });
    if (!result.ok) {
      throw new Error('should start');
    }
    await patientData.save({
      attentionId: result.attentionId,
      data: { birthDate: '1994-03-07', weightTenthsKg },
      userId: USER,
    });
    clockState.now += 60_000;
    return result.attentionId;
  };
  const advance = (ms = 60_000): void => {
    clockState.now += ms;
  };
  return {
    ...offline,
    repository,
    attentions,
    flow,
    count,
    database,
    startWithPatient,
    advance,
    control,
    clockState,
  };
};

export type Setup = ReturnType<typeof setup>;
