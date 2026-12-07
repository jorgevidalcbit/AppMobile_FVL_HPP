/**
 * Fakes of the contact services of the Hospital Padrino (HU-13): what the panel of P-05 and P-07 reads
 * and what it registers, without a database or the rules. They record each call, so the tests check
 * what the panel asked for. Free of any test framework: they also run where `jest` does not exist.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.1
 */

import type {
  ContactPrompt,
  LoadContactPromptResult,
  RegisterContactInput,
  RegisterContactResult,
  RegisteredContact,
} from '../../src/features/atencion/application/contact-service';
import type { ContactNotice } from '../../src/features/atencion/application/contact-prompt';
import type { ContactServices } from '../../src/features/atencion/infrastructure/attention-services';

export const MSG_34: ContactNotice = {
  id: 'MSG-34',
  text: 'Comuníquese con el Hospital Padrino.',
  critical: true,
};
export const MSG_16: ContactNotice = {
  id: 'MSG-16',
  text: 'Tan pronto pueda establezca contacto con Hospital Padrino.',
  critical: false,
};
export const MSG_15: ContactNotice = {
  id: 'MSG-15',
  text: 'Inicie proceso de remisión como Urgencia Vital a través de la estrategia del hospital padrino.',
  critical: true,
};

// 2026-12-04 14:32 en Colombia (UTC-5), el instante que los textos de las pruebas muestran como 14:32.
export const CONTACT_AT = Date.UTC(2026, 11, 4, 19, 32, 0);
export const CONTACT_OFFSET_MIN = -300;

export const contactAt = (index: number, occurredAt = CONTACT_AT): RegisteredContact => ({
  eventId: `contact-${index}`,
  occurredAt,
  offsetMin: CONTACT_OFFSET_MIN,
  reason: 'HPP_CONFIRMATION',
});

export const promptOf = (overrides: Partial<ContactPrompt> = {}): LoadContactPromptResult => ({
  ok: true,
  prompt: {
    reason: 'HPP_CONFIRMATION',
    notices: [MSG_34],
    contacts: [],
    settled: false,
    open: true,
    ...overrides,
  },
});

// Los métodos se pueden reemplazar en una prueba (por ejemplo para frenar un registro).
export type FakeContactServices = { -readonly [K in keyof ContactServices]: ContactServices[K] } & {
  // Lo que se pidió, en orden.
  readonly loads: { attentionId: string; userId: string; screen: string }[];
  readonly registrations: RegisterContactInput[];
  // Cada registro responde con esto; por omisión guarda un contacto.
  nextRegister: (input: RegisterContactInput, count: number) => RegisterContactResult;
  prompt: LoadContactPromptResult | Error;
};

export const createFakeContactServices = (
  prompt: LoadContactPromptResult | Error = promptOf(),
): FakeContactServices => {
  const fake: FakeContactServices = {
    loads: [],
    registrations: [],
    prompt,
    nextRegister: (_input, count) => ({
      ok: true,
      saved: true,
      contacts: Array.from({ length: count }, (_, index) => contactAt(index + 1)),
    }),
    loadContactPrompt: async (attentionId, userId, screen) => {
      fake.loads.push({ attentionId, userId, screen });
      if (fake.prompt instanceof Error) {
        throw fake.prompt;
      }
      return fake.prompt;
    },
    registerContact: async (input, afterSave) => {
      fake.registrations.push(input);
      const result = fake.nextRegister(input, fake.registrations.length);
      if (result.ok && result.saved) {
        afterSave?.();
      }
      return result;
    },
  };
  return fake;
};
