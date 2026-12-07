/**
 * The «Contactar Hospital Padrino» button of the header (HU-13, CA-13.2 to CA-13.4, CA-13.9). It opens
 * the dialer of the phone with the configured number; the call goes by the phone network, so it works
 * with no data network. With no number it says to look in the directory of the institution, and with
 * no dialer (a device without telephony) it shows the number so the user can copy it; in both cases
 * the attention is not blocked and nothing fails. The app sends nothing to the hospital: it only dials
 * (CA-13.10).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { useCallback, useState } from 'react';
import { Linking } from 'react-native';

import { getPadrinoPhone, type PadrinoPhone } from '../../../core/config/padrino-phone';

export type PadrinoCallState =
  | { readonly kind: 'idle' }
  // No hay número configurado: se muestra la instrucción de consultar el directorio (CA-13.3).
  | { readonly kind: 'no-number' }
  // No hay marcador o telefonía: se muestra el número para copiarlo (CA-13.4).
  | { readonly kind: 'no-dialer'; readonly display: string };

export type UsePadrinoCallInput = {
  // Solo para pruebas: de dónde sale el número y cómo se abre el marcador.
  readonly getPhone?: () => PadrinoPhone | null;
  readonly open?: (url: string) => Promise<void>;
};

export type PadrinoCall = {
  readonly state: PadrinoCallState;
  readonly call: () => Promise<void>;
  readonly dismiss: () => void;
};

const IDLE: PadrinoCallState = { kind: 'idle' };

export const dialUrlOf = (phone: PadrinoPhone): string => `tel:${phone.dial}`;

export const usePadrinoCall = ({
  getPhone = getPadrinoPhone,
  open = (url: string) => Linking.openURL(url),
}: UsePadrinoCallInput = {}): PadrinoCall => {
  const [state, setState] = useState<PadrinoCallState>(IDLE);

  const call = useCallback(async (): Promise<void> => {
    const phone = getPhone();
    if (phone === null) {
      setState({ kind: 'no-number' });
      return;
    }
    try {
      await open(dialUrlOf(phone));
      setState(IDLE);
    } catch {
      // Sin telefonía o sin marcador: no es un fallo de la atención, solo se ofrece el número.
      setState({ kind: 'no-dialer', display: phone.display });
    }
  }, [getPhone, open]);

  const dismiss = useCallback((): void => setState(IDLE), []);

  return { state, call, dismiss };
};
