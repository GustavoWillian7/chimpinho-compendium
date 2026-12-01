import type { JSONContent } from '@tiptap/react';
import { api } from '../../lib/api';
import type { TagRef } from '../tags/api';

export type NoteSummary = {
  id: string;
  nodeId: string;
  type: 'note' | 'flashcard_deck';
  title: string;
  position: string;
  favorite: boolean;
  tags: TagRef[];
  createdAt: string;
  updatedAt: string;
};

export type Note = NoteSummary & { content: JSONContent };

export const listNotes = (nodeId: string) =>
  api<NoteSummary[]>('GET', `/api/v1/nodes/${nodeId}/items`);
export const createNote = (nodeId: string, title: string, type: NoteSummary['type'] = 'note') =>
  api<Note>('POST', `/api/v1/nodes/${nodeId}/items`, { title, type });
export const getNote = (id: string) => api<Note>('GET', `/api/v1/items/${id}`);
export const updateNote = (id: string, patch: { title?: string; content?: JSONContent }) =>
  api<Note>('PATCH', `/api/v1/items/${id}`, patch);
export const deleteNote = (id: string) => api('DELETE', `/api/v1/items/${id}`);

/** `beforeId`: fica antes dessa nota; `afterId`: depois; nenhum dos dois: vai para o fim. */
export type MoveNote = { nodeId?: string; beforeId?: string; afterId?: string };
export const moveNote = (id: string, to: MoveNote) =>
  api<NoteSummary>('POST', `/api/v1/items/${id}/move`, to);
