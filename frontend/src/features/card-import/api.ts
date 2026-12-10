import { api } from '../../lib/api';
import type { ParsedCard } from './parse';

export type GroupResult = {
  topics: string[];
  deck: string;
  deckId: string | null;
  newDeck: boolean;
  added: number;
  skipped: number;
};
export type TreeResult = {
  topicsCreated: number;
  decksCreated: number;
  added: number;
  skipped: number;
  groups: GroupResult[];
};
export type DeckResult = { added: number; skipped: number };

export const importTree = (body: {
  parentId: string | null;
  dryRun: boolean;
  groups: { topics: string[]; deck: string; cards: ParsedCard[] }[];
}) => api<TreeResult>('POST', '/api/v1/import/cards', body);

export const importIntoDeck = (deckId: string, body: { dryRun: boolean; cards: ParsedCard[] }) =>
  api<DeckResult>('POST', `/api/v1/items/${deckId}/cards/import`, body);
