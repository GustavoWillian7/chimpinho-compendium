import { api } from '../../lib/api';
import type { ItemType } from '../../lib/paths';

/** Situação de um destino citado com [[...]] (vem junto com a nota). */
export type LinkState = {
  id: string;
  title: string | null;
  type: ItemType | null;
  /** Na lixeira ou apagado de vez: o link aparece riscado. */
  deleted: boolean;
};

/** Item com o tópico onde está (seletor do [[ e painel "Mencionada em"). */
export type LinkedItem = {
  id: string;
  type: ItemType;
  title: string;
  nodeId: string;
  nodeTitle: string;
};

export const searchLinkTargets = (q: string, exclude: string) => {
  const params = new URLSearchParams({ exclude });
  if (q.trim()) params.set('q', q.trim());
  return api<LinkedItem[]>('GET', `/api/v1/link-targets?${params}`);
};

export const getBacklinks = (id: string) => api<LinkedItem[]>('GET', `/api/v1/items/${id}/backlinks`);
