/**
 * Render tests for P-08 «ABCDE» (HU-14): A, B and C in order with the stage, the dose of each uterotonic,
 * the oxygen of the step B with its picture, «Hecho» that saves and shows the hour as text, the route of
 * the misoprostol with buttons, another dose of a medicine, the correction with a second press, the notices
 * MSG-18 and MSG-17 of the rules, the uterine massage only when the rules offer it, «Continuar» that never
 * waits for any step, a closed attention that is only read, and the loading, the missing attention and the
 * failed read (CA-14.1 to CA-14.16). The service of the treatment is injected.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { LoadAbcdeResult } from '../../../../src/features/atencion';
import { AttentionReadOnlyProvider } from '../../../../src/features/atencion/presentation/read-only-context';
import { ABCDE_TEXTS } from '../../../../src/features/manejo/presentation/abcde-texts';
import { AbcdeScreen } from '../../../../src/features/manejo/presentation/components/abcde-screen';
import type { AbcdeApi } from '../../../../src/features/manejo/presentation/use-abcde';
import {
  createFakeAbcde,
  FIRST_CLOCK,
  loadedOf,
  markOf,
  MSG_17_TEXT,
  MSG_18_TEXT,
  type FakeAbcde,
  type ViewOverrides,
} from '../../../support/abcde-views';

jest.mock('../../../../src/features/atencion/infrastructure/attention-services', () => ({
  getAbcdeServices: () => {
    throw new Error('these tests inject the services');
  },
}));

jest.setTimeout(30_000);

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

type Rendered = {
  readonly fake: FakeAbcde;
  readonly onContinue: jest.Mock;
  readonly onBack: jest.Mock;
  readonly requestSync: jest.Mock;
};

const renderWith = async (
  api: AbcdeApi,
  fake: FakeAbcde,
  { closed = false, pollMs }: { closed?: boolean; pollMs?: number } = {},
): Promise<Rendered> => {
  const handlers = { onContinue: jest.fn(), onBack: jest.fn(), requestSync: jest.fn() };
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <AttentionReadOnlyProvider value={closed}>
        <AbcdeScreen
          attentionId="a-1"
          userId="user-1"
          services={api}
          pollMs={pollMs}
          {...handlers}
        />
      </AttentionReadOnlyProvider>
    </SafeAreaProvider>,
  );
  return { fake, ...handlers };
};

const renderReady = async (
  overrides: ViewOverrides = {},
  options: { closed?: boolean; pollMs?: number } = {},
): Promise<Rendered> => {
  const fake = createFakeAbcde(overrides);
  const rendered = await renderWith(fake.api, fake, options);
  await screen.findByTestId('abcde-step-A');
  return rendered;
};

const press = async (testID: string): Promise<void> => {
  await fireEvent.press(screen.getByTestId(testID));
};

describe('P-08 · what it shows (CA-14.1, CA-14.4, CA-14.9, CA-14.10, CA-14.11)', () => {
  it('shows A, B and C in that order with the stage', async () => {
    await renderReady({ stage: 2 });
    expect(screen.getByTestId('abcde-stage')).toHaveTextContent('Estadio II');
    const steps = ['abcde-step-A', 'abcde-step-B', 'abcde-step-C'].map((id) =>
      screen.getByTestId(id),
    );
    expect(steps).toHaveLength(3);
    expect(screen.getByText('A · Vía aérea')).toBeTruthy();
    expect(screen.getByText('B · Respiración')).toBeTruthy();
    expect(screen.getByText('C · Circulación y paquete de primera línea')).toBeTruthy();
  });

  it('puts the oxygen with its picture in the step B, and the doses next to each medicine', async () => {
    await renderReady();
    expect(screen.getByTestId('abcde-detail-VENTILATION')).toHaveTextContent(
      'Administre oxígeno por máscara con bolsa reservorio a 10 litros por minuto',
    );
    expect(screen.getByTestId('abcde-oxygen-image', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId('abcde-detail-OXYTOCIN')).toHaveTextContent(
      '40 unidades en 500 cc de solución salina a 60 cc/hora por bomba de infusión',
    );
    expect(screen.getByTestId('abcde-detail-METHYLERGONOVINE')).toHaveTextContent(
      '0,2 mg IM cada 20 minutos las dos primeras dosis y luego cada 4 horas',
    );
    expect(screen.getByTestId('abcde-detail-MISOPROSTOL')).toHaveTextContent(
      '800 mcg sublingual u 800 mcg intrarrectal',
    );
    expect(screen.getByTestId('abcde-detail-TRANEXAMIC_ACID')).toHaveTextContent(
      '1 g IV en infusión rápida en los primeros 3 minutos del diagnóstico',
    );
  });

  it('says the single 500 cc bolus in stage I', async () => {
    await renderReady({ stage: 1 });
    expect(screen.getByTestId('abcde-detail-FLUID_BOLUS')).toHaveTextContent(
      'Bolo único precalentado de 500 cc de cristaloides',
    );
  });

  it('says the 250 mL boluses in stage III', async () => {
    await renderReady({ stage: 3, massage: false });
    expect(screen.getByTestId('abcde-detail-FLUID_BOLUS')).toHaveTextContent(
      'Bolos de cristaloides precalentados de 250 mL',
    );
  });

  it('keeps «si disponible» in the lab request of low complexity (V-39)', async () => {
    await renderReady({ stage: 2, level: 'LOW' });
    expect(screen.getByTestId('abcde-detail-LAB_REQUEST')).toHaveTextContent(
      'Solicite hemograma, PTT, INR y fibrinógeno (si disponible).',
    );
  });

  it('takes «si disponible» out of the lab request in medium or high complexity stage III (V-39)', async () => {
    await renderReady({ stage: 3, level: 'MEDIUM_HIGH', massage: false });
    expect(screen.getByTestId('abcde-detail-LAB_REQUEST')).toHaveTextContent(
      'Solicite PTT, INR y fibrinógeno.',
    );
  });

  it('offers the uterine massage only when the rules do', async () => {
    await renderReady({ massage: true });
    expect(screen.getByTestId('abcde-row-UTERINE_MASSAGE')).toBeTruthy();
  });

  it('does not offer the uterine massage in stage III', async () => {
    await renderReady({ stage: 3, massage: false });
    expect(screen.queryByTestId('abcde-row-UTERINE_MASSAGE')).toBeNull();
  });
});

describe('P-08 · «Hecho» (CA-14.2, CA-14.3, CA-14.16)', () => {
  it('saves a step with the hour of the device and says it as text with the hour', async () => {
    const { fake, requestSync } = await renderReady();
    await press('abcde-mark-AIRWAY');
    await waitFor(() => {
      expect(screen.getByTestId('abcde-marked-AIRWAY-0')).toBeTruthy();
    });
    expect(fake.marked).toEqual([{ item: 'AIRWAY', route: null }]);
    expect(screen.getByTestId('abcde-marked-AIRWAY-0')).toHaveTextContent(
      /^Hecho a las \d\d:\d\d$/,
    );
    expect(requestSync).toHaveBeenCalledTimes(1);
    // Un paso se hace una sola vez: ya no hay botón «Hecho» para él.
    expect(screen.queryByTestId('abcde-mark-AIRWAY')).toBeNull();
  });

  it('shows the hour of what was already registered', async () => {
    await renderReady({ marks: { AIRWAY: [markOf('e-1')] } });
    expect(screen.getByTestId('abcde-marked-AIRWAY-0')).toHaveTextContent(
      `Hecho a las ${FIRST_CLOCK}`,
    );
  });

  it('registers a medicine and offers another dose, with its number', async () => {
    await renderReady();
    await press('abcde-mark-OXYTOCIN');
    await waitFor(() => {
      expect(screen.getByTestId('abcde-marked-OXYTOCIN-0')).toHaveTextContent(
        /^Dosis 1 · hecha a las/,
      );
    });
    await press('abcde-mark-OXYTOCIN');
    await waitFor(() => {
      expect(screen.getByTestId('abcde-marked-OXYTOCIN-1')).toHaveTextContent(
        /^Dosis 2 · hecha a las/,
      );
    });
    expect(screen.getByText(ABCDE_TEXTS.anotherDose)).toBeTruthy();
  });

  it('asks for the route of the misoprostol with two buttons and registers the one pressed (CA-14.6)', async () => {
    const { fake } = await renderReady();
    expect(screen.queryByTestId('abcde-mark-MISOPROSTOL')).toBeNull();
    expect(screen.getByText('Sublingual')).toBeTruthy();
    expect(screen.getByText('Intrarrectal')).toBeTruthy();
    await press('abcde-mark-MISOPROSTOL-INTRARRECTAL');
    await waitFor(() => {
      expect(screen.getByTestId('abcde-marked-MISOPROSTOL-0')).toHaveTextContent(
        /^Dosis 1 · intrarrectal · hecha a las/,
      );
    });
    expect(fake.marked).toEqual([{ item: 'MISOPROSTOL', route: 'INTRARRECTAL' }]);
  });

  it('shows a notice when the save fails, and keeps what is on the screen', async () => {
    const fake = createFakeAbcde();
    const failing: AbcdeApi = {
      ...fake.api,
      markTreatment: () => Promise.reject(new Error('disk')),
    };
    await renderWith(failing, fake);
    await screen.findByTestId('abcde-step-A');
    await press('abcde-mark-AIRWAY');
    expect(await screen.findByTestId('abcde-save-notice')).toHaveTextContent(
      ABCDE_TEXTS.saveFailed,
    );
    expect(screen.getByTestId('abcde-mark-AIRWAY')).toBeTruthy();
  });

  it('shows the reason when the service refuses (limit of registrations)', async () => {
    const fake = createFakeAbcde();
    const refusing: AbcdeApi = {
      ...fake.api,
      markTreatment: () => Promise.resolve({ ok: false, error: 'LIMITE_DE_REGISTROS' }),
    };
    await renderWith(refusing, fake);
    await screen.findByTestId('abcde-step-A');
    await press('abcde-mark-OXYTOCIN');
    expect(await screen.findByTestId('abcde-save-notice')).toHaveTextContent(
      ABCDE_TEXTS.limitReached,
    );
  });
});

describe('P-08 · correction (CA-14.13)', () => {
  it('asks a second press before voiding, and voids the registration that was pressed', async () => {
    const { fake } = await renderReady({
      marks: { OXYTOCIN: [markOf('e-1', { ordinal: 1 })] },
    });
    await press('abcde-correct-OXYTOCIN-0');
    expect(screen.getByTestId('abcde-void-confirm-OXYTOCIN')).toHaveTextContent(
      `Se quitará el registro de las ${FIRST_CLOCK}`,
    );
    expect(fake.voided).toEqual([]);
    await press('abcde-void-yes-OXYTOCIN');
    await waitFor(() => {
      expect(screen.queryByTestId('abcde-marked-OXYTOCIN-0')).toBeNull();
    });
    expect(fake.voided).toEqual(['e-1']);
  });

  it('keeps the registration when the second press is «No, conservar»', async () => {
    const { fake } = await renderReady({
      marks: { OXYTOCIN: [markOf('e-1', { ordinal: 1 })] },
    });
    await press('abcde-correct-OXYTOCIN-0');
    await press('abcde-void-no-OXYTOCIN');
    expect(screen.queryByTestId('abcde-void-confirm-OXYTOCIN')).toBeNull();
    expect(screen.getByTestId('abcde-marked-OXYTOCIN-0')).toBeTruthy();
    expect(fake.voided).toEqual([]);
  });
});

describe('P-08 · notices of the rules (CA-14.5, CA-14.7)', () => {
  it('shows MSG-18 and MSG-17 with the text of the rules', async () => {
    await renderReady({
      notices: [
        { id: 'MSG-18', text: MSG_18_TEXT },
        { id: 'MSG-17', text: MSG_17_TEXT },
      ],
    });
    expect(screen.getByTestId('abcde-notice-MSG-18')).toHaveTextContent(MSG_18_TEXT);
    expect(screen.getByTestId('abcde-notice-MSG-17')).toHaveTextContent(MSG_17_TEXT);
  });

  it('shows no notice when the rules give none', async () => {
    await renderReady();
    expect(screen.queryByTestId('abcde-notices')).toBeNull();
  });

  it('reads again by itself while the reminder is pending and shows MSG-17 when the rules give it', async () => {
    jest.useFakeTimers();
    try {
      const fake = createFakeAbcde({
        marks: { TRANEXAMIC_ACID: [markOf('e-1', { ordinal: 1 })] },
        watchReminder: true,
      });
      await renderWith(fake.api, fake, { pollMs: 1000 });
      await screen.findByTestId('abcde-step-A');
      expect(screen.queryByTestId('abcde-notice-MSG-17')).toBeNull();
      fake.set({ notices: [{ id: 'MSG-17', text: MSG_17_TEXT }], watchReminder: false });
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1100);
      });
      expect(await screen.findByTestId('abcde-notice-MSG-17')).toHaveTextContent(MSG_17_TEXT);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('P-08 · «Continuar» and «Volver» (CA-14.8)', () => {
  it('continues with nothing marked', async () => {
    const { onContinue } = await renderReady();
    await press('abcde-continue');
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it('goes back to the management', async () => {
    const { onBack } = await renderReady();
    await press('abcde-back');
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});

describe('P-08 · closed attention (CA-14.15)', () => {
  it('is only read: it shows what was done and no button to mark or correct', async () => {
    await renderReady({ marks: { AIRWAY: [markOf('e-1')] } }, { closed: true });
    expect(screen.getByTestId('abcde-marked-AIRWAY-0')).toBeTruthy();
    expect(screen.getByTestId('abcde-read-only')).toHaveTextContent(ABCDE_TEXTS.closed);
    expect(screen.queryByTestId('abcde-mark-OXYTOCIN')).toBeNull();
    expect(screen.queryByTestId('abcde-correct-AIRWAY-0')).toBeNull();
    expect(screen.queryByTestId('abcde-mark-MISOPROSTOL-SUBLINGUAL')).toBeNull();
    // «Continuar» sigue disponible para consultar lo que sigue.
    expect(screen.getByTestId('abcde-continue')).toBeTruthy();
  });

  it('is only read when the service says the attention is not open', async () => {
    await renderReady({ open: false });
    expect(screen.getByTestId('abcde-read-only')).toBeTruthy();
    expect(screen.queryByTestId('abcde-mark-AIRWAY')).toBeNull();
  });
});

describe('P-08 · loading, missing attention and failed read', () => {
  const stuck = (): AbcdeApi => ({
    ...createFakeAbcde().api,
    loadAbcde: () => new Promise<LoadAbcdeResult>(() => undefined),
  });

  it('says it is reading, and «Continuar» does not wait for it', async () => {
    const fake = createFakeAbcde();
    const { onContinue } = await renderWith(stuck(), fake);
    expect(screen.getByTestId('abcde-status')).toHaveTextContent(ABCDE_TEXTS.loading);
    await press('abcde-continue');
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it('says the attention was not found', async () => {
    const fake = createFakeAbcde();
    await renderWith(
      {
        ...fake.api,
        loadAbcde: () => Promise.resolve({ ok: false, error: 'ATENCION_NO_ENCONTRADA' }),
      },
      fake,
    );
    expect(await screen.findByTestId('abcde-status')).toHaveTextContent(ABCDE_TEXTS.notFound);
  });

  it('says the rules are not available and offers to try again', async () => {
    const fake = createFakeAbcde();
    let calls = 0;
    await renderWith(
      {
        ...fake.api,
        loadAbcde: () => {
          calls += 1;
          return Promise.resolve(
            calls === 1 ? { ok: false, error: 'REGLAS_NO_DISPONIBLES' } : loadedOf(),
          );
        },
      },
      fake,
    );
    expect(await screen.findByText(ABCDE_TEXTS.rulesUnavailable)).toBeTruthy();
    await fireEvent.press(screen.getByText(ABCDE_TEXTS.retry));
    expect(await screen.findByTestId('abcde-step-A')).toBeTruthy();
  });

  it('says it could not read, and tries again', async () => {
    const fake = createFakeAbcde();
    let calls = 0;
    await renderWith(
      {
        ...fake.api,
        loadAbcde: () => {
          calls += 1;
          return calls === 1 ? Promise.reject(new Error('disk')) : Promise.resolve(loadedOf());
        },
      },
      fake,
    );
    expect(await screen.findByText(ABCDE_TEXTS.readError)).toBeTruthy();
    await fireEvent.press(screen.getByText(ABCDE_TEXTS.retry));
    expect(await screen.findByTestId('abcde-step-A')).toBeTruthy();
  });
});
