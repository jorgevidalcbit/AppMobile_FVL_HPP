/**
 * Render tests for the contact panel of the Hospital Padrino on P-05 and P-07 (HU-13, CA-13.1,
 * CA-13.5, CA-13.9, CA-13.11): the notice of the rules is prominent and announced as an alert with a
 * large «Hecho»; after «Hecho» it stops being prominent, says the hour of the contact in text and
 * offers another contact; a double press saves once; a closed attention only shows the hour; a failed
 * read hides the panel and a failed save keeps it with a message. The services are injected.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { ContactPanel } from '../../../../src/features/atencion/presentation/components/contact-panel';
import { CONTACT_TEXTS } from '../../../../src/features/atencion/presentation/contact-texts';
import {
  contactAt,
  createFakeContactServices,
  MSG_15,
  MSG_16,
  MSG_34,
  promptOf,
  type FakeContactServices,
} from '../../../support/contact-fakes';
import { alertsIn, minHeightOf } from '../../../support/tree';

jest.mock('../../../../src/features/atencion/infrastructure/attention-services', () => ({
  getAttentionServices: () => {
    throw new Error('these tests inject the services');
  },
}));

jest.setTimeout(20_000);

let services: FakeContactServices;
const requestSync = jest.fn();

const renderPanel = async (screenId: 'P-05' | 'P-07' = 'P-05') => {
  await render(
    <ContactPanel
      attentionId="a-1"
      userId="user-1"
      screen={screenId}
      services={services}
      requestSync={requestSync}
    />,
  );
};

beforeEach(() => {
  services = createFakeContactServices();
  requestSync.mockReset();
});

describe('ContactPanel · aviso prominente (CA-13.1, CA-13.11)', () => {
  it('asks for the notice of the screen of the attention of the user', async () => {
    await renderPanel('P-07');
    await waitFor(() => expect(services.loads).toHaveLength(1));
    expect(services.loads[0]).toEqual({ attentionId: 'a-1', userId: 'user-1', screen: 'P-07' });
  });

  it('shows the text of the rules and is announced as an alert, with a large «Hecho»', async () => {
    await renderPanel();
    expect(await screen.findByTestId('contact-panel-MSG-34')).toHaveTextContent(MSG_34.text);
    expect(alertsIn(screen.getByTestId('contact-panel-notices'))).toHaveLength(1);
    expect(screen.getByTestId('contact-panel-done')).toHaveTextContent(CONTACT_TEXTS.done);
    expect(minHeightOf(screen.getByTestId('contact-panel-done'))).toBeGreaterThanOrEqual(64);
    expect(screen.queryByTestId('contact-panel-done-at')).toBeNull();
  });

  it('shows every notice of the stage in the order the panel gives them', async () => {
    services.prompt = promptOf({ reason: 'STAGE', notices: [MSG_15, MSG_16] });
    await renderPanel('P-07');
    expect(await screen.findByTestId('contact-panel-MSG-15')).toHaveTextContent(
      'Inicie proceso de remisión como Urgencia Vital',
      { exact: false },
    );
    expect(screen.getByTestId('contact-panel-MSG-16')).toHaveTextContent(MSG_16.text);
  });

  it('shows nothing when the rules ask for no contact (CA-13.8)', async () => {
    services.prompt = promptOf({ notices: [] });
    await renderPanel('P-07');
    await waitFor(() => expect(services.loads).toHaveLength(1));
    expect(screen.queryByTestId('contact-panel')).toBeNull();
  });

  it('shows nothing when the attention cannot be read, and does not fail', async () => {
    services.prompt = new Error('disk');
    await renderPanel();
    await waitFor(() => expect(services.loads).toHaveLength(1));
    expect(screen.queryByTestId('contact-panel')).toBeNull();
  });

  it('shows nothing when the rules are not available', async () => {
    services.prompt = { ok: false, error: 'REGLAS_NO_DISPONIBLES' };
    await renderPanel();
    await waitFor(() => expect(services.loads).toHaveLength(1));
    expect(screen.queryByTestId('contact-panel')).toBeNull();
  });
});

describe('ContactPanel · «Hecho» (CA-13.5, CA-13.9, CA-13.11)', () => {
  it('registers the contact once and asks for the sync only after saving', async () => {
    await renderPanel();
    await fireEvent.press(await screen.findByTestId('contact-panel-done'));
    await waitFor(() => expect(services.registrations).toHaveLength(1));
    expect(services.registrations[0]).toEqual({
      attentionId: 'a-1',
      userId: 'user-1',
      screen: 'P-05',
    });
    await waitFor(() => expect(requestSync).toHaveBeenCalledTimes(1));
  });

  it('stops being prominent and tells the hour in text (CA-13.5, CA-13.11)', async () => {
    await renderPanel();
    await fireEvent.press(await screen.findByTestId('contact-panel-done'));
    expect(await screen.findByTestId('contact-panel-done-at')).toHaveTextContent(
      'Contacto registrado a las 14:32.',
    );
    // El texto del aviso sigue a la vista, pero ya no se anuncia como alerta que interrumpe.
    expect(screen.getByTestId('contact-panel-MSG-34')).toHaveTextContent(MSG_34.text);
    expect(screen.getByTestId('contact-panel-notices').props.accessibilityLiveRegion).toBe('none');
    expect(screen.getByTestId('contact-panel-done')).toHaveTextContent(CONTACT_TEXTS.another);
  });

  it('allows more than one contact and says how many there are', async () => {
    await renderPanel();
    await fireEvent.press(await screen.findByTestId('contact-panel-done'));
    await screen.findByTestId('contact-panel-done-at');
    await fireEvent.press(screen.getByTestId('contact-panel-done'));
    await waitFor(() => expect(services.registrations).toHaveLength(2));
    expect(await screen.findByText(/\(2 contactos\)/)).toBeTruthy();
  });

  it('opens already settled when a contact was registered before, with its hour', async () => {
    services.prompt = promptOf({ contacts: [contactAt(1)], settled: true });
    await renderPanel();
    expect(await screen.findByTestId('contact-panel-done-at')).toHaveTextContent(
      'Contacto registrado a las 14:32.',
    );
    expect(screen.getByTestId('contact-panel-done')).toHaveTextContent(CONTACT_TEXTS.another);
  });

  it('shows the notice prominent again when the contacts do not settle it (a new evaluation)', async () => {
    services.prompt = promptOf({ contacts: [contactAt(1)], settled: false });
    await renderPanel();
    expect(await screen.findByTestId('contact-panel-done')).toHaveTextContent(CONTACT_TEXTS.done);
    expect(screen.getByTestId('contact-panel-done-at')).toHaveTextContent('14:32');
  });

  it('saves once on a double press while it is saving', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const original = services.registerContact;
    services.registerContact = async (input, afterSave) => {
      await gate;
      return original(input, afterSave);
    };
    await renderPanel();
    const button = await screen.findByTestId('contact-panel-done');
    await fireEvent.press(button);
    await fireEvent.press(button);
    release();
    await waitFor(() => expect(services.registrations).toHaveLength(1));
  });

  it('keeps the panel and says so when saving fails, and the press can be repeated', async () => {
    services.nextRegister = () => ({ ok: false, error: 'LIMITE_DE_CONTACTOS' });
    await renderPanel();
    await fireEvent.press(await screen.findByTestId('contact-panel-done'));
    expect(await screen.findByTestId('contact-panel-error')).toHaveTextContent(
      CONTACT_TEXTS.limitReached,
    );
    expect(screen.getByTestId('contact-panel-done')).toHaveTextContent(CONTACT_TEXTS.done);
    expect(screen.queryByTestId('contact-panel-done-at')).toBeNull();
  });

  it('says it could not register when the service throws', async () => {
    services.registerContact = async () => {
      throw new Error('disk');
    };
    await renderPanel();
    await fireEvent.press(await screen.findByTestId('contact-panel-done'));
    expect(await screen.findByTestId('contact-panel-error')).toHaveTextContent(
      CONTACT_TEXTS.saveError,
    );
  });

  it('does not offer «Hecho» when the attention is closed, but shows the hours', async () => {
    services.prompt = promptOf({ contacts: [contactAt(1)], settled: true, open: false });
    await renderPanel();
    expect(await screen.findByTestId('contact-panel-done-at')).toHaveTextContent('14:32');
    expect(screen.queryByTestId('contact-panel-done')).toBeNull();
  });
});
