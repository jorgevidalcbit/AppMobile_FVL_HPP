/**
 * Routes each session status may show: its landing route plus, while unauthenticated, the
 * registration and email code screens, and, once authenticated, the attention flow.
 *
 * @author Juan David Romero
 * @version 1.1.0
 */

import type { AuthStatus } from '../domain/auth-types';

export type SessionRoute =
  | '/email-sign-in'
  | '/register'
  | '/email-code'
  | '/pin-setup'
  | '/pin'
  | '/dashboard'
  | '/atencion'
  | '/misconfigured';

export const ROUTE_BY_STATUS: Readonly<Record<AuthStatus, SessionRoute | null>> = {
  checking: null,
  unauthenticated: '/email-sign-in',
  'pin-setup': '/pin-setup',
  locked: '/pin',
  authenticated: '/dashboard',
  misconfigured: '/misconfigured',
};

const EXTRA_ROUTES_BY_STATUS: Readonly<Partial<Record<AuthStatus, readonly SessionRoute[]>>> = {
  unauthenticated: ['/register', '/email-code'],
  // La atención se abre desde el menú principal; con el PIN bloqueado no se llega a ella.
  authenticated: ['/atencion'],
};

export const isRouteAllowed = (status: AuthStatus, route: SessionRoute): boolean =>
  ROUTE_BY_STATUS[status] === route || (EXTRA_ROUTES_BY_STATUS[status]?.includes(route) ?? false);
