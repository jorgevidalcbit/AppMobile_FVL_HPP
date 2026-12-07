/**
 * Tests for the milestones that the app reads from the rules (HU-12, R-CR-05 to R-CR-30, CA-12.4): the
 * five minutes with their interventions, the same sentence as MSG-14 of the engine, no milestone
 * without a confirmed HPP in the engine and an empty list if the engine fails. The minutes and the
 * texts belong to the rules: the tests only check that the app reads them.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { readMilestoneCatalog } from '../../../../src/features/atencion/application/milestones';
import { milestoneMessage, MS_PER_MINUTE } from '../../../../src/features/atencion/domain';
import { PORT } from '../../../core/motor/support';

describe('readMilestoneCatalog', () => {
  it('reads the five milestones of the protocol with their interventions (CA-12.4)', () => {
    expect(readMilestoneCatalog(PORT)).toEqual([
      { minute: 5, intervention: 'diagnóstico' },
      { minute: 10, intervention: 'manejo con medicamentos' },
      { minute: 15, intervention: 'traje antichoque no neumático' },
      { minute: 20, intervention: 'balón' },
      { minute: 30, intervention: 'decisión de cirugía' },
    ]);
  });

  it('says the same sentence as MSG-14 of the engine, so the screen and the rules never differ', () => {
    const state = PORT.newSession({
      pantalla: 'P-00',
      ahora: 40 * MS_PER_MINUTE,
      sesion: { hpp_confirmada: true, t_confirmacion: 0, hitos_notificados: [] },
    });
    const shown = PORT.evaluate(state, 'P-00', 'mostrar', { registrarHistorial: false });
    const engineTexts = shown.alertas.filter((a) => a.msg === 'MSG-14').map((a) => a.texto);
    expect(engineTexts).toEqual(readMilestoneCatalog(PORT).map(milestoneMessage));
    expect(engineTexts).toHaveLength(5);
  });

  it('gives nothing for an engine that is not confirmed and nothing due (rules, not code)', () => {
    const notConfirmed = PORT.newSession({
      pantalla: 'P-00',
      ahora: 40 * MS_PER_MINUTE,
      sesion: { hpp_confirmada: false, t_confirmacion: null, hitos_notificados: [] },
    });
    const shown = PORT.evaluate(notConfirmed, 'P-00', 'mostrar', { registrarHistorial: false });
    expect(shown.alertas.filter((a) => a.msg === 'MSG-14')).toEqual([]);
  });

  it('is empty, and does not throw, when the engine fails (CA-E08.7)', () => {
    const broken = {
      ...PORT,
      newSession: () => {
        throw new Error('rules failed');
      },
    };
    expect(readMilestoneCatalog(broken)).toEqual([]);
  });

  it('ignores alerts without a minute or an intervention', () => {
    const odd = {
      ...PORT,
      evaluate: () => ({
        ...PORT.evaluate(PORT.newSession(), 'P-00', 'mostrar', { registrarHistorial: false }),
        alertas: [
          { msg: 'MSG-14', params: { hito: 'cinco', intervencion: 'x' } },
          { msg: 'MSG-14', params: { hito: 5 } },
          { msg: 'MSG-14', params: { hito: 10, intervencion: 'manejo' } },
          { msg: 'MSG-08', params: { hito: 20, intervencion: 'otro mensaje' } },
        ],
      }),
    } as unknown as typeof PORT;
    expect(readMilestoneCatalog(odd)).toEqual([{ minute: 10, intervention: 'manejo' }]);
  });
});
