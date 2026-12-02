import { api } from '../../lib/api';

export type TrashEntry = {
  kind: 'node' | 'item' | 'card';
  id: string;
  title: string;
  /** Só em items: nota, deck, checklist ou link. */
  type?: string;
  /** Tópico (ou deck, para cartas) onde estava. */
  location: string | null;
  /** Nome do tópico apagado que precisa ser restaurado antes. */
  blockedBy: string | null;
  deletedAt: string;
  expiresAt: string;
};

export const listTrash = () => api<TrashEntry[]>('GET', '/api/v1/trash');
export const restoreEntry = (e: TrashEntry) =>
  api('POST', `/api/v1/trash/${e.kind}/${e.id}/restore`);
export const removeEntry = (e: TrashEntry) => api('DELETE', `/api/v1/trash/${e.kind}/${e.id}`);
export const emptyTrash = () => api('DELETE', '/api/v1/trash');
