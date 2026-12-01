import { api } from '../../lib/api';
import type { ItemType } from '../../lib/paths';
import type { TagRef } from '../tags/api';

export type SearchHit = {
  id: string;
  nodeId: string;
  nodeTitle: string;
  nodeArchived: boolean;
  type: ItemType;
  title: string;
  snippet: string;
  updatedAt: string;
  tags?: TagRef[];
};

export const searchItems = (q: string, tag?: string) => {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (tag) params.set('tag', tag);
  return api<SearchHit[]>('GET', `/api/v1/search?${params.toString()}`);
};
