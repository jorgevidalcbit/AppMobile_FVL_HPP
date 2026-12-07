/**
 * Maps application and backend errors to catalog messages, with the offline message of each
 * screen. The errors of the access (unknown email, wrong credentials, account waiting for
 * confirmation) share one generic message, so the screen never tells whether an email exists
 * (CA-E05.6).
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

import { isAppError, type AppErrorCode } from '../../../core/errors/app-error';
import { errorMessage, type ErrorMessageId } from '../../../core/errors/error-catalog';
import { STORAGE_MESSAGE } from './auth-messages';

// Un solo texto para todo lo que sea «no pude ingresar con estos datos».
const GENERIC_ACCESS_ERROR = 'N-31' satisfies ErrorMessageId;

export const SERVER_CODE_MESSAGE_IDS: Readonly<Record<string, ErrorMessageId>> = {
  CODIGO_ACCESO_INVALIDO: 'N-01',
  CODIGO_ACCESO_VENCIDO: 'N-02',
  CODIGO_ACCESO_INVALIDADO: 'N-03',
  CODIGO_ACCESO_NO_EXISTE: GENERIC_ACCESS_ERROR,
  CODIGO_CONFIRMACION_INVALIDO: 'N-01',
  CODIGO_CONFIRMACION_VENCIDO: 'N-02',
  CODIGO_CONFIRMACION_INVALIDADO: 'N-03',
  RATE_LIMIT_EXCEDIDO: 'N-04',
  SESION_INVALIDA: 'N-05',
  TOKEN_INVALIDO: 'N-05',
  ERROR_INTERNO: 'EX-20',
  VALIDACION_FALLIDA: 'N-11',
  CATALOGO_INVALIDO: 'N-11',
  USUARIO_YA_EXISTE: 'EX-03',
  CREDENCIALES_INVALIDAS: GENERIC_ACCESS_ERROR,
  CUENTA_POR_CONFIRMAR: GENERIC_ACCESS_ERROR,
  USUARIO_NO_ENCONTRADO: GENERIC_ACCESS_ERROR,
  CUENTA_DESACTIVADA: 'N-20',
  CUENTA_INACTIVA: 'N-20',
  CUENTA_NO_ACTIVA: 'N-20',
};

const APP_CODE_MESSAGE_IDS: Readonly<Partial<Record<AppErrorCode, ErrorMessageId>>> = {
  timeout: 'EX-21',
  captcha: 'EX-18',
  'invalid-response': 'EX-20',
  'account-pending': GENERIC_ACCESS_ERROR,
  'account-inactive': 'N-20',
  'account-disabled': 'N-20',
};

const SERVER_FAILURE_STATUS = 500;

export type OfflineMessageId = Extract<ErrorMessageId, 'EX-05' | 'EX-19' | 'N-29'>;

// En la instalación inicial (todavía no hay usuario inscrito) sin red se explica que hace falta conexión.
export const accessOfflineId = (isInitialInstall: boolean): OfflineMessageId =>
  isInitialInstall ? 'N-29' : 'EX-19';

const messageIdOf = (
  offlineId: OfflineMessageId,
  code: AppErrorCode,
  serverCode?: string,
  status?: number,
) => {
  const byServerCode = serverCode ? SERVER_CODE_MESSAGE_IDS[serverCode] : undefined;
  if (byServerCode) {
    return byServerCode;
  }
  if (code === 'network') {
    return offlineId;
  }
  if (APP_CODE_MESSAGE_IDS[code]) {
    return APP_CODE_MESSAGE_IDS[code];
  }
  return code === 'unknown' && status !== undefined && status >= SERVER_FAILURE_STATUS
    ? 'EX-20'
    : undefined;
};

export const toErrorMessage = (
  error: unknown,
  fallback: string,
  offlineId: OfflineMessageId = 'EX-19',
): string => {
  if (!isAppError(error)) {
    return fallback;
  }
  const id = messageIdOf(offlineId, error.code, error.serverCode, error.status);
  if (id) {
    return errorMessage(id);
  }
  return error.code === 'storage' ? STORAGE_MESSAGE : fallback;
};
