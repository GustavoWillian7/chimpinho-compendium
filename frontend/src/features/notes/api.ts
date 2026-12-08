import type { JSONContent } from '@tiptap/react';
import { api } from '../../lib/api';
import type { ItemType } from '../../lib/paths';
import type { TagRef } from '../tags/api';
import type { LinkState } from '../item-links/api';

export type NoteSummary = {
  id: string;
  nodeId: string;
  type: ItemType;
  title: string;
  position: string;
  favorite: boolean;
  tags: TagRef[];
  createdAt: string;
  updatedAt: string;
  /** Só em links. */
  url?: string;
  /** Só em checklists. */
  progress?: { done: number; total: number };
};

/** `links`: situação dos itens citados com [[...]] (só no GET de nota/deck). */
export type Note = NoteSummary & { content: JSONContent; links?: LinkState[] };

/** Conteúdo inicial; obrigatório para links (a URL). */
export type NewItem = { title: string; type?: ItemType; content?: unknown };

export const listNotes = (nodeId: string) =>
  api<NoteSummary[]>('GET', `/api/v1/nodes/${nodeId}/items`);
export const createNote = (nodeId: string, item: NewItem) =>
  api<Note>('POST', `/api/v1/nodes/${nodeId}/items`, { type: 'note', ...item });
export const getNote = (id: string) => api<Note>('GET', `/api/v1/items/${id}`);
export const updateNote = (id: string, patch: { title?: string; content?: JSONContent }) =>
  api<Note>('PATCH', `/api/v1/items/${id}`, patch);
export const deleteNote = (id: string) => api('DELETE', `/api/v1/items/${id}`);

/** `beforeId`: fica antes dessa nota; `afterId`: depois; nenhum dos dois: vai para o fim. */
export type MoveNote = { nodeId?: string; beforeId?: string; afterId?: string };
export const moveNote = (id: string, to: MoveNote) =>
  api<NoteSummary>('POST', `/api/v1/items/${id}/move`, to);

export type VersionSummary = { id: string; title: string; createdAt: string };

export const listVersions = (id: string) =>
  api<VersionSummary[]>('GET', `/api/v1/items/${id}/versions`);
export const getVersion = (id: string, versionId: string) =>
  api<VersionSummary & { text: string }>('GET', `/api/v1/items/${id}/versions/${versionId}`);
export const restoreVersion = (id: string, versionId: string) =>
  api<Note>('POST', `/api/v1/items/${id}/versions/${versionId}/restore`);
