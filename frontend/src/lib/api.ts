import { loadSnapshot } from './offline/store';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

let onUnauthorized: (() => void) | undefined;

// Chamado quando uma rota da API (fora de /api/auth) responde 401: a sessão
// expirou no meio do uso. As rotas de auth respondem 401 por senha errada etc.
export function setUnauthorizedHandler(fn: (() => void) | undefined) {
  onUnauthorized = fn;
}

// Última escrita em andamento por rota, para um clique repetido não enviar de novo.
const inFlight = new Map<string, { key: string; promise: Promise<unknown> }>();
let writes = 0;
const listeners = new Set<() => void>();
const addWrites = (delta: number) => {
  writes += delta;
  listeners.forEach((fn) => fn());
};

/** Para o indicador de "em andamento": quantas escritas estão no ar. */
export const pendingWrites = () => writes;
export const subscribeWrites = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

/**
 * Escrita igual à última ainda pendente na mesma rota reaproveita a resposta.
 * Só a última conta: ligar, desligar e ligar de novo continua enviando os três.
 */
export function api<T>(method: Method, path: string, body?: unknown): Promise<T> {
  if (method === 'GET') return send<T>(method, path, body);
  const key = `${method} ${JSON.stringify(body)}`;
  const last = inFlight.get(path);
  if (last?.key === key) return last.promise as Promise<T>;
  addWrites(1);
  const promise: Promise<T> = send<T>(method, path, body).finally(() => {
    if (inFlight.get(path)?.promise === promise) inFlight.delete(path);
    addWrites(-1);
  });
  inFlight.set(path, { key, promise });
  return promise;
}

/** Sem conexão com o servidor: leituras vêm da cópia local; escritas falham com `offline`. */
let offline = false;
const offlineListeners = new Set<() => void>();
function setOffline(value: boolean) {
  if (offline === value) return;
  offline = value;
  offlineListeners.forEach((fn) => fn());
}
export const isOffline = () => offline;
export const subscribeOffline = (fn: () => void) => {
  offlineListeners.add(fn);
  return () => void offlineListeners.delete(fn);
};

export const isOfflineError = (e: unknown) => e instanceof ApiError && e.code === 'offline';

// Content-Type só quando há corpo: o Fastify rejeita JSON vazio.
async function send<T>(method: Method, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: 'include',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    // Falha de rede (sem internet ou servidor fora do ar): leitura cai na cópia offline.
    setOffline(true);
    if (method === 'GET') {
      const cached = (await loadSnapshot())?.responses[path];
      if (cached !== undefined) return structuredClone(cached) as T;
    }
    throw new ApiError(0, 'offline');
  }
  setOffline(false);
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch (error) {
    // O proxy da hospedagem responde erros em texto puro (ex.: 413).
    if (res.ok) throw error;
  }
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/api/auth/')) onUnauthorized?.();
    const obj = (data ?? {}) as { error?: string; code?: string; message?: string };
    throw new ApiError(res.status, obj.error ?? obj.code ?? obj.message ?? 'unknown_error');
  }
  return data as T;
}
