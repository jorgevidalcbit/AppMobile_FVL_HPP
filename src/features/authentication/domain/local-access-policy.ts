/**
 * Decisions of the local access that do not need the network (F8.1, F8.3): which screen the app
 * opens on and when the user is asked to sign in again. Clinical use is never one of the things
 * these rules can take away: a session that expired, a PIN that is old or a long time without
 * network only ask for a new sign in, and that only conditions the synchronization.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

// Pantalla con la que abre la app a partir de lo que hay en el dispositivo, con o sin red.
export type StartScreen = 'unauthenticated' | 'locked';

export type StartFacts = {
  readonly hasEnrolledUser: boolean;
  readonly hasPinVerifier: boolean;
};

// Con usuario inscrito y PIN la app abre en el PIN, que funciona sin red; sin ellos pide correo y código
// (la instalación inicial, que sí necesita red).
export const decideStartScreen = ({ hasEnrolledUser, hasPinVerifier }: StartFacts): StartScreen =>
  hasEnrolledUser && hasPinVerifier ? 'locked' : 'unauthenticated';

export type ReauthSignals = {
  readonly pinExpired: boolean;
  readonly offlineWindowExpired: boolean;
};

// Cualquiera de las señales activa el aviso de «ingresar de nuevo»; ninguna impide usar la app.
export const requiresReauth = ({ pinExpired, offlineWindowExpired }: ReauthSignals): boolean =>
  pinExpired || offlineWindowExpired;
