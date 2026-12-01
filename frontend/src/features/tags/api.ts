import { api } from '../../lib/api';

export type TagRef = { id: string; name: string };
export type TagCount = TagRef & { count: number };
export type Favorites = {
  nodes: { id: string; title: string }[];
  items: { id: string; nodeId: string; type: string; title: string }[];
};

export const MAX_TAGS = 20;
export const MAX_TAG_LENGTH = 50;

export const listTags = () => api<TagCount[]>('GET', '/api/v1/tags');
export const setItemTags = (itemId: string, names: string[]) =>
  api<TagRef[]>('PUT', `/api/v1/items/${itemId}/tags`, { names });

export const getFavorites = () => api<Favorites>('GET', '/api/v1/favorites');
export const setItemFavorite = (id: string, favorite: boolean) =>
  api('PATCH', `/api/v1/items/${id}`, { favorite });
export const setNodeFavorite = (id: string, favorite: boolean) =>
  api('PATCH', `/api/v1/nodes/${id}`, { favorite });

/** Link da busca filtrada por uma tag. */
export const tagSearchPath = (name: string) => `/search?tag=${encodeURIComponent(name)}`;
