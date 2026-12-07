/**
 * Where a reevaluation was started from (HU-06, R-RE-00): the route to come back to and the screen
 * of the rules engine that stands for it. The header P-00 sits over every screen of the attention,
 * so the origin is read from the route that is on screen when «Reevaluar» is pressed. The summary of
 * the attention and any route that is not one of the clinical screens count as P-05, the result,
 * which is the screen the rules fall back to. Pure code.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import type { ReevaluationOrigin } from './attention-store';

const RESULT_SCREEN = 'P-05';

// Última parte de la ruta de cada pantalla clínica y la pantalla del motor que le corresponde.
const SCREEN_OF_SEGMENT: Readonly<Record<string, string>> = {
  resultado: RESULT_SCREEN,
  severidad: 'P-06',
  manejo: 'P-07',
  abcde: 'P-08',
  historial: 'P-13',
};

const withoutQuery = (pathname: string): string =>
  (pathname.split('?')[0] ?? '').replace(/\/+$/, '');

export const originOf = (attentionId: string, pathname: string): ReevaluationOrigin => {
  const base = `/atencion/${attentionId}`;
  const path = withoutQuery(pathname);
  const segment = path.startsWith(`${base}/`) ? path.slice(base.length + 1) : '';
  const screen = SCREEN_OF_SEGMENT[segment];
  return screen === undefined
    ? { attentionId, route: base, screen: RESULT_SCREEN }
    : { attentionId, route: `${base}/${segment}`, screen };
};

// Las pantallas de la evaluación en curso: ahí «Reevaluar» no abre otra evaluación encima.
export const isEvaluationRoute = (pathname: string): boolean =>
  withoutQuery(pathname).includes('/evaluacion');
