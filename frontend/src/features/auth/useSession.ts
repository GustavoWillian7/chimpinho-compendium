import { useQuery, type QueryClient } from '@tanstack/react-query';
import { fetchMe } from './api';

export const sessionKey = ['me'] as const;

export function useSession() {
  return useQuery({ queryKey: sessionKey, queryFn: fetchMe, staleTime: 60_000, retry: false });
}

let expired = false;

/** Sessão expirou no meio do uso: descarta os dados em cache e volta ao login. */
export function expireSession(qc: QueryClient) {
  // Sem sessão conhecida (primeira visita, logout) não é expiração.
  if (!qc.getQueryData(sessionKey)) return;
  expired = true;
  qc.removeQueries({ predicate: (q) => q.queryKey[0] !== sessionKey[0] });
  qc.setQueryData(sessionKey, null);
}

export const isSessionExpired = () => expired;
export const clearSessionExpired = () => {
  expired = false;
};
