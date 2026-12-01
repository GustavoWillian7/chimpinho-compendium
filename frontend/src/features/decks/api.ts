import { api } from '../../lib/api';
import type { NoteSummary } from '../notes/api';

/** FSRS: 0 nova, 1 aprendendo, 2 revisão, 3 reaprendendo. */
export type CardState = 0 | 1 | 2 | 3;

export type Card = {
  id: string;
  deckId: string;
  front: string;
  back: string;
  position: string;
  state: CardState;
  dueAt: string;
  reps: number;
  lapses: number;
  lastReviewAt: string | null;
};

export type Answer = 'again' | 'hard' | 'good' | 'easy';
export const ANSWERS: Answer[] = ['again', 'hard', 'good', 'easy'];
export const RATING: Record<Answer, 1 | 2 | 3 | 4> = { again: 1, hard: 2, good: 3, easy: 4 };

/** Carta da fila, com o vencimento que cada resposta daria. */
export type QueueCard = Card & { next: Record<Answer, string> };

export type Deck = Omit<NoteSummary, 'type'> & {
  type: 'flashcard_deck';
  settings: { newPerDay: number };
};

export type DeckSummary = {
  deckId: string;
  nodeId: string;
  title: string;
  due: number;
  new: number;
};
export type Summary = { total: number; decks: DeckSummary[] };

export const getDeck = (id: string) => api<Deck>('GET', `/api/v1/items/${id}`);
export const updateDeck = (
  id: string,
  patch: { title?: string; settings?: { newPerDay: number } },
) => api<Deck>('PATCH', `/api/v1/items/${id}`, patch);
export const deleteDeck = (id: string) => api('DELETE', `/api/v1/items/${id}`);

export const listCards = (deckId: string) => api<Card[]>('GET', `/api/v1/items/${deckId}/cards`);
export const createCard = (deckId: string, front: string, back: string) =>
  api<Card>('POST', `/api/v1/items/${deckId}/cards`, { front, back });
export const updateCard = (id: string, patch: { front?: string; back?: string }) =>
  api<Card>('PATCH', `/api/v1/cards/${id}`, patch);
export const deleteCard = (id: string) => api('DELETE', `/api/v1/cards/${id}`);

export const getQueue = (deckId?: string) =>
  api<{ cards: QueueCard[] }>(
    'GET',
    `/api/v1/review/queue${deckId ? `?deckId=${encodeURIComponent(deckId)}` : ''}`,
  );
export const reviewCard = (id: string, answer: Answer, elapsedMs: number) =>
  api<Card>('POST', `/api/v1/cards/${id}/review`, {
    rating: RATING[answer],
    elapsedMs: Math.round(elapsedMs),
  });
export const getSummary = () => api<Summary>('GET', '/api/v1/review/summary');

export const getPreferences = () => api<{ timezone: string }>('GET', '/api/v1/preferences');
export const setPreferences = (timezone: string) =>
  api<{ timezone: string }>('PUT', '/api/v1/preferences', { timezone });
