/**
 * Route of P-02 «Datos de la paciente»: it opens right after starting an attention and from the
 * summary to correct the data (`?modo=editar`). The first capture goes on to the clinical evaluation
 * (P-03, D3-19); editing goes back to where it came from. The session gives the user and the pass of
 * synchronization to request after saving; the feature never imports the session.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import { router, useLocalSearchParams } from 'expo-router';
import type { ReactElement } from 'react';

import { PatientDataScreen } from '../../../src/features/atencion';
import { useAuthStore, useRequestSync } from '../../../src/features/authentication';

const EDIT_MODE = 'editar';

const first = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? (value[0] ?? '') : (value ?? '');

export default function PatientDataRoute(): ReactElement {
  const params = useLocalSearchParams<{ id?: string | string[]; modo?: string | string[] }>();
  const attentionId = first(params.id);
  const editing = first(params.modo) === EDIT_MODE;
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const requestSync = useRequestSync('after-save');

  const toSummary = (): void => router.replace(`/atencion/${attentionId}`);
  // En edición el resumen sigue debajo: se vuelve a él. La primera captura no tiene nada debajo.
  const leave = (): void => {
    if (editing && router.canGoBack()) {
      router.back();
    } else if (editing) {
      toSummary();
    } else {
      router.replace('/dashboard');
    }
  };
  const saved = (): void => {
    if (editing && router.canGoBack()) {
      router.back();
    } else if (editing) {
      toSummary();
    } else {
      router.replace(`/atencion/${attentionId}/evaluacion`);
    }
  };

  return (
    <PatientDataScreen
      attentionId={attentionId}
      userId={userId}
      editing={editing}
      requestSync={requestSync}
      onSaved={saved}
      onCancel={leave}
    />
  );
}
