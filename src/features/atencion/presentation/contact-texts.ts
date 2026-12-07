/**
 * Texts of the contact with the Hospital Padrino (HU-13), in Spanish. The notices themselves (MSG-34,
 * MSG-15, MSG-16) are the rules engine's and are not copied here; the texts of the instruction without
 * a number and of the missing dialer are proposals pending confirmation by the Fundación.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

export const CONTACT_TEXTS = {
  // Botón del aviso de P-05 y P-07 que registra el contacto (CA-13.5).
  done: 'Hecho',
  doneHint: 'Registra la hora en que se hizo el contacto con el Hospital Padrino.',
  another: 'Registrar otro contacto',
  anotherHint: 'Registra una hora de contacto más con el Hospital Padrino.',
  region: 'Contacto con el Hospital Padrino',
  // «Contacto registrado a las 14:32» y, si hay más de uno, cuántos van (la hora es la del último).
  doneAt: (clock: string, count: number): string =>
    count > 1
      ? `Contacto registrado a las ${clock} (${count} contactos).`
      : `Contacto registrado a las ${clock}.`,
  saveError: 'No se pudo registrar el contacto. Intente de nuevo.',
  readError: 'No se pudo leer el contacto con el Hospital Padrino.',
  limitReached: 'Ya se registró el máximo de contactos de esta atención.',
  closeAttentionNote: 'La atención está cerrada: el contacto solo se consulta.',
} as const;

export const PADRINO_CALL_TEXTS = {
  // Sin número configurado (CA-13.3): la instrucción propuesta, sin fallar.
  noNumber:
    'No hay un número configurado para el Hospital Padrino. Consulte el directorio de la institución para comunicarse.',
  // Sin marcador o sin telefonía (CA-13.4): el número aparece para copiarlo, sin bloquear la atención.
  noDialer: 'Este dispositivo no puede marcar. Copie el número y comuníquese desde otro teléfono.',
  numberLabel: (display: string): string => `Número del Hospital Padrino: ${display}`,
  close: 'Cerrar',
  region: 'Aviso del contacto con el Hospital Padrino',
} as const;
