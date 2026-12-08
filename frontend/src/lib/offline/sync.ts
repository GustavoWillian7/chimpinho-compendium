import { useSyncExternalStore } from 'react';
import { api, isOffline, subscribeOffline } from '../api';
import {
  clearSnapshot,
  currentSnapshot,
  loadSnapshot,
  saveSnapshot,
  subscribeSnapshot,
  type Snapshot,
} from './store';

/** Ao abrir o app, só busca de novo se a cópia tiver mais que isso. */
export const STALE_MS = 10 * 60 * 1000;

let syncing: Promise<Snapshot> | null = null;

/** Baixa a cópia do servidor e guarda no aparelho. */
export function syncSnapshot(): Promise<Snapshot> {
  syncing ??= api<Snapshot>('GET', '/api/v1/offline/snapshot')
    .then(async (snap) => {
      await saveSnapshot(snap);
      // Pede ao service worker que guarde todos os arquivos do app (telas ainda não abertas).
      navigator.serviceWorker?.controller?.postMessage({ type: 'precache' });
      return snap;
    })
    .finally(() => {
      syncing = null;
    });
  return syncing;
}

/**
 * Chamado com a sessão aberta: apaga cópia de outro usuário e atualiza se estiver velha.
 * Falhas são silenciosas (sem internet, a cópia antiga continua valendo).
 */
export async function syncIfStale(userId: string, maxAgeMs = STALE_MS) {
  const saved = await loadSnapshot();
  if (saved && saved.userId !== userId) await clearSnapshot();
  const fresh = saved?.userId === userId && Date.now() - Date.parse(saved.generatedAt) < maxAgeMs;
  if (fresh) return;
  await syncSnapshot().catch(() => {});
}

/** A cópia guardada (ou null), atualizando a tela quando muda. */
export const useSnapshot = () => useSyncExternalStore(subscribeSnapshot, currentSnapshot);

/** O app está sem conexão com o servidor (a última requisição falhou na rede). */
export const useOffline = () => useSyncExternalStore(subscribeOffline, isOffline);
