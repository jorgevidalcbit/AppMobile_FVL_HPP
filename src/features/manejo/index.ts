/**
 * Public surface of the management module (clinical module M3, HU-11 and HU-14): P-07 «Manejo
 * inmediato» (leader, positions of the team, «Hecho» and «Iniciar ABCDE») and P-08 «ABCDE» (steps A, B
 * and C with their medicines), plus the provisional screen of «Continuar» (HU-18 replaces it). It depends
 * only on the core `atencion`, through its public surface; no screen here knows the rules engine or
 * the database.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

export { AbcdeScreen } from './presentation/components/abcde-screen';
export { ControlPendingScreen } from './presentation/components/control-pending-screen';
export { ManagementScreen } from './presentation/components/management-screen';
