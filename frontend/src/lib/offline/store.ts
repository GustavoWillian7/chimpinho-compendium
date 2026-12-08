/**
 * Cópia local para leitura offline (IndexedDB). Um registro só: as respostas das rotas
 * de leitura pelo caminho exato, de um usuário. Apagada ao sair.
 */
export type Snapshot = {
  version: 1;
  userId: string;
  /** Quando o servidor montou a cópia (ISO). */
  generatedAt: string;
  responses: Record<string, unknown>;
};

const DB = 'compendium-offline';
const STORE = 'snapshot';
const KEY = 'current';

// Em memória para não abrir o IndexedDB a cada requisição; undefined = ainda não lido.
let memory: Snapshot | null | undefined;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

export const subscribeSnapshot = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

function open(): Promise<IDBDatabase> | null {
  if (typeof indexedDB === 'undefined') return null;
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  const pending = open();
  if (!pending) return undefined;
  const db = await pending;
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export async function loadSnapshot(): Promise<Snapshot | null> {
  if (memory !== undefined) return memory;
  try {
    const saved = await run<Snapshot | undefined>('readonly', (s) => s.get(KEY));
    memory = saved?.version === 1 ? saved : null;
  } catch {
    memory = null;
  }
  notify();
  return memory;
}

/** Leitura síncrona do que já foi carregado (para a tela). */
export const currentSnapshot = () => memory ?? null;

export async function saveSnapshot(snapshot: Snapshot) {
  memory = snapshot;
  notify();
  await run('readwrite', (s) => s.put(snapshot, KEY)).catch(() => {});
}

export async function clearSnapshot() {
  memory = null;
  notify();
  await run('readwrite', (s) => s.delete(KEY)).catch(() => {});
}
