/**
 * Classification of local database failures into application errors. A full
 * disk is told apart from any other failure because the user can act on it;
 * the engine's message is never kept (it may quote SQL with clinical values).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { createAppError, isAppError, type AppError } from '../../../core/errors/app-error';

// SQLITE_FULL y errores de escritura de disco, según el texto que entrega el motor.
const DISK_FULL_PATTERN = /database or disk is full|SQLITE_FULL|no space left|disk full/i;

export const toStorageError = (error: unknown): AppError => {
  if (isAppError(error)) {
    return error;
  }
  const message = error instanceof Error ? error.message : '';
  return DISK_FULL_PATTERN.test(message)
    ? createAppError('storage-full', 'Not enough space to save')
    : createAppError('storage', 'Local storage failed');
};
