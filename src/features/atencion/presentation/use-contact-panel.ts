/**
 * Data and actions of the contact panel of P-05 and P-07 (HU-13): it reads the notice of the rules
 * and the contacts already registered, and registers a new contact when «Hecho» is pressed. While it
 * saves, a second press is ignored. A failure to read hides the panel (the attention goes on without
 * it) and a failure to save keeps the panel and says so. After saving, the panel is settled: the notice
 * stops being prominent and shows the hour of the contact (CA-13.5). The services are injected so the
 * panel can be tested without a database.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import type { ContactPrompt, RegisterContactResult } from '../application/contact-service';
import type { ContactScreen } from '../domain';
import type { ContactServices } from '../infrastructure/attention-services';
import { CONTACT_TEXTS } from './contact-texts';

export type ContactPanelState =
  // Leyendo, sin nada que pedir en esta pantalla o sin poder leer: no se muestra el panel.
  | { readonly status: 'hidden' }
  | {
      readonly status: 'ready';
      readonly prompt: ContactPrompt;
      readonly saving: boolean;
      readonly error: string | null;
    };

export type UseContactPanelInput = {
  readonly attentionId: string;
  readonly userId: string;
  readonly screen: ContactScreen;
  readonly services: ContactServices;
  // Pide el envío al servidor tras guardar (`useRequestSync('after-save')`).
  readonly requestSync?: () => void;
  // Cambia cuando algo pudo cambiar el aviso (una evaluación nueva, un ciclo de sincronización).
  readonly refreshKey?: string;
};

export type ContactPanel = {
  readonly state: ContactPanelState;
  readonly register: () => Promise<void>;
};

const errorTextOf = (error: Extract<RegisterContactResult, { ok: false }>['error']): string =>
  error === 'LIMITE_DE_CONTACTOS' ? CONTACT_TEXTS.limitReached : CONTACT_TEXTS.saveError;

export const useContactPanel = ({
  attentionId,
  userId,
  screen,
  services,
  requestSync,
  refreshKey = '',
}: UseContactPanelInput): ContactPanel => {
  const [state, setState] = useState<ContactPanelState>({ status: 'hidden' });
  const servicesRef = useRef(services);
  const syncRef = useRef(requestSync);
  const savingRef = useRef(false);

  useEffect(() => {
    servicesRef.current = services;
    syncRef.current = requestSync;
  });

  useEffect(() => {
    let active = true;
    Promise.resolve()
      .then(() => servicesRef.current.loadContactPrompt(attentionId, userId, screen))
      .then((result) => {
        if (!active) {
          return;
        }
        setState(
          result.ok && result.prompt.notices.length > 0
            ? { status: 'ready', prompt: result.prompt, saving: false, error: null }
            : { status: 'hidden' },
        );
      })
      .catch(() => {
        if (active) {
          setState({ status: 'hidden' });
        }
      });
    return () => {
      active = false;
    };
  }, [attentionId, userId, screen, refreshKey]);

  const register = useCallback(async (): Promise<void> => {
    if (savingRef.current) {
      return;
    }
    savingRef.current = true;
    setState((current) =>
      current.status === 'ready' ? { ...current, saving: true, error: null } : current,
    );
    try {
      const result = await servicesRef.current.registerContact(
        { attentionId, userId, screen },
        () => syncRef.current?.(),
      );
      setState((current) => {
        if (current.status !== 'ready') {
          return current;
        }
        if (result.ok) {
          // Un contacto registrado ahora es posterior a la última medición: el aviso queda atendido.
          return {
            ...current,
            saving: false,
            error: null,
            prompt: { ...current.prompt, contacts: result.contacts, settled: true },
          };
        }
        return {
          ...current,
          saving: false,
          error: errorTextOf(result.error),
          prompt:
            result.error === 'ATENCION_CERRADA'
              ? { ...current.prompt, open: false }
              : current.prompt,
        };
      });
    } catch {
      setState((current) =>
        current.status === 'ready'
          ? { ...current, saving: false, error: CONTACT_TEXTS.saveError }
          : current,
      );
    } finally {
      savingRef.current = false;
    }
  }, [attentionId, userId, screen]);

  return { state, register };
};
