/**
 * Tells the screens of an attention whether its data is read only. A closed attention keeps its
 * data to read and nothing else (CA-E06.5); each screen disables its editing when this is true.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { createContext, useContext } from 'react';

const ReadOnlyContext = createContext(false);

export const AttentionReadOnlyProvider = ReadOnlyContext.Provider;

export const useAttentionReadOnly = (): boolean => useContext(ReadOnlyContext);
