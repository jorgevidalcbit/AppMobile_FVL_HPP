/**
 * Tests for the origin of a reevaluation (HU-06, CA-06.4, R-RE-00): the screen of the rules engine
 * and the route the person comes back to, read from the route on screen when «Reevaluar» is pressed
 * on the header, and the routes where no other evaluation is opened on top.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  isEvaluationRoute,
  originOf,
} from '../../../../src/features/atencion/presentation/reevaluation-origin';

const ID = 'a-1';

describe('originOf', () => {
  it.each([
    ['resultado', 'P-05'],
    ['severidad', 'P-06'],
    ['manejo', 'P-07'],
    ['abcde', 'P-08'],
    ['historial', 'P-13'],
  ] as const)('maps /%s to the screen %s of the engine and comes back to it', (segment, screen) => {
    expect(originOf(ID, `/atencion/${ID}/${segment}`)).toEqual({
      attentionId: ID,
      route: `/atencion/${ID}/${segment}`,
      screen,
    });
  });

  it('counts the summary of the attention as P-05 and comes back to the summary', () => {
    expect(originOf(ID, `/atencion/${ID}`)).toEqual({
      attentionId: ID,
      route: `/atencion/${ID}`,
      screen: 'P-05',
    });
  });

  it('counts a route that is not a clinical screen as P-05', () => {
    expect(originOf(ID, `/atencion/${ID}/datos-paciente`)).toMatchObject({
      route: `/atencion/${ID}`,
      screen: 'P-05',
    });
  });

  it('ignores a query and a trailing slash', () => {
    expect(originOf(ID, `/atencion/${ID}/severidad/?x=1`)).toMatchObject({
      route: `/atencion/${ID}/severidad`,
      screen: 'P-06',
    });
  });

  it('does not take the screen of another attention', () => {
    expect(originOf(ID, '/atencion/otra/severidad')).toMatchObject({
      route: `/atencion/${ID}`,
      screen: 'P-05',
    });
  });
});

describe('isEvaluationRoute', () => {
  it.each([
    [`/atencion/${ID}/evaluacion`, true],
    [`/atencion/${ID}/evaluacion/resumen`, true],
    [`/atencion/${ID}/resultado`, false],
    [`/atencion/${ID}/historial`, false],
    [`/atencion/${ID}`, false],
  ] as const)('%s → %s', (pathname, expected) => {
    expect(isEvaluationRoute(pathname)).toBe(expected);
  });
});
