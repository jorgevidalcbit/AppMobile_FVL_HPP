/**
 * Tests for the status to route map that guards the stack.
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

import type { AuthStatus } from '../../../../src/features/authentication/domain/auth-types';
import {
  isRouteAllowed,
  ROUTE_BY_STATUS,
  type SessionRoute,
} from '../../../../src/features/authentication/presentation/routes';

const ROUTES: readonly SessionRoute[] = [
  '/email-sign-in',
  '/register',
  '/email-code',
  '/pin-setup',
  '/pin',
  '/dashboard',
  '/atencion',
  '/misconfigured',
];

describe('routes by status', () => {
  it('allows only the PIN screen while locked', () => {
    expect(ROUTES.filter((route) => isRouteAllowed('locked', route))).toEqual(['/pin']);
  });

  it('allows no route while checking', () => {
    expect(ROUTES.filter((route) => isRouteAllowed('checking', route))).toEqual([]);
  });

  it('allows only the email sign in, the registration and the code screen while unauthenticated', () => {
    expect(ROUTES.filter((route) => isRouteAllowed('unauthenticated', route))).toEqual([
      '/email-sign-in',
      '/register',
      '/email-code',
    ]);
  });

  it.each(
    (Object.entries(ROUTE_BY_STATUS) as [AuthStatus, SessionRoute | null][]).filter(
      ([status]) => status !== 'unauthenticated' && status !== 'authenticated',
    ),
  )('%s exposes at most one route', (status, route) => {
    const allowed = ROUTES.filter((candidate) => isRouteAllowed(status, candidate));
    expect(allowed).toEqual(route ? [route] : []);
  });

  it('allows the main menu and the attention flow once authenticated, and nothing else', () => {
    expect(ROUTES.filter((route) => isRouteAllowed('authenticated', route))).toEqual([
      '/dashboard',
      '/atencion',
    ]);
  });

  it('never allows the attention flow before the PIN is entered', () => {
    for (const status of [
      'checking',
      'locked',
      'pin-setup',
      'unauthenticated',
      'misconfigured',
    ] as const) {
      expect(isRouteAllowed(status, '/atencion')).toBe(false);
    }
  });

  it('lands on the email sign in when unauthenticated', () => {
    expect(ROUTE_BY_STATUS.unauthenticated).toBe('/email-sign-in');
  });
});
