import { api } from '../../lib/api';
import type { NoteSummary } from '../notes/api';

export type LinkContent = { type: 'link'; url: string; description?: string };

export type LinkItem = Omit<NoteSummary, 'type'> & { type: 'link'; content: LinkContent };

export const getLink = (id: string) => api<LinkItem>('GET', `/api/v1/items/${id}`);
export const updateLink = (id: string, patch: { title?: string; content?: LinkContent }) =>
  api<LinkItem>('PATCH', `/api/v1/items/${id}`, patch);
export const deleteLink = (id: string) => api('DELETE', `/api/v1/items/${id}`);
