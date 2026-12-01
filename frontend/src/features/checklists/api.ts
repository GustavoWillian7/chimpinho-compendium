import { api } from '../../lib/api';
import type { NoteSummary } from '../notes/api';

export type ChecklistEntry = { id: string; text: string; done: boolean };
export type ChecklistContent = { type: 'checklist'; entries: ChecklistEntry[] };

export type Checklist = Omit<NoteSummary, 'type'> & {
  type: 'checklist';
  content: ChecklistContent;
};

export const MAX_ENTRY_LENGTH = 500;

export const getChecklist = (id: string) => api<Checklist>('GET', `/api/v1/items/${id}`);
export const updateChecklist = (
  id: string,
  patch: { title?: string; content?: ChecklistContent },
) => api<Checklist>('PATCH', `/api/v1/items/${id}`, patch);
export const deleteChecklist = (id: string) => api('DELETE', `/api/v1/items/${id}`);

/** `crypto.randomUUID` só existe em contexto seguro (https/localhost); no celular pela rede local, não. */
export function newEntryId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
