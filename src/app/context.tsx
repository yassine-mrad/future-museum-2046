import { createContext, useContext } from 'react';
import type { Runtime } from './runtime';

const RuntimeContext = createContext<Runtime | null>(null);
export const RuntimeProvider = RuntimeContext.Provider;

export function useRuntime(): Runtime {
  const rt = useContext(RuntimeContext);
  if (!rt) throw new Error('RuntimeProvider manquant');
  return rt;
}
