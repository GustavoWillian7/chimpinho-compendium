import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createCard,
  deleteCard,
  deleteDeck,
  getDeck,
  getSummary,
  listCards,
  updateCard,
  updateDeck,
} from './api';

export const deckKey = (id: string) => ['deck', id] as const;
export const cardsKey = (deckId: string) => ['cards', deckId] as const;
export const summaryKey = ['review', 'summary'] as const;

export const useDeck = (id: string) =>
  useQuery({ queryKey: deckKey(id), queryFn: () => getDeck(id) });
export const useCards = (deckId: string) =>
  useQuery({ queryKey: cardsKey(deckId), queryFn: () => listCards(deckId) });
export const useSummary = () => useQuery({ queryKey: summaryKey, queryFn: getSummary });

export function useDeckMutations(deckId: string) {
  const qc = useQueryClient();
  const refreshCards = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: cardsKey(deckId) }),
      qc.invalidateQueries({ queryKey: summaryKey }),
    ]);
  const refreshDeck = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: deckKey(deckId) }),
      qc.invalidateQueries({ queryKey: ['items', 'node'] }),
      qc.invalidateQueries({ queryKey: summaryKey }),
    ]);
  return {
    addCard: useMutation({
      mutationFn: (v: { front: string; back: string }) => createCard(deckId, v.front, v.back),
      onSuccess: refreshCards,
    }),
    editCard: useMutation({
      mutationFn: (v: { id: string; front: string; back: string }) =>
        updateCard(v.id, { front: v.front, back: v.back }),
      onSuccess: refreshCards,
    }),
    removeCard: useMutation({
      mutationFn: (id: string) => deleteCard(id),
      onSuccess: refreshCards,
    }),
    update: useMutation({
      mutationFn: (patch: { title?: string; settings?: { newPerDay: number } }) =>
        updateDeck(deckId, patch),
      onSuccess: refreshDeck,
    }),
    remove: useMutation({ mutationFn: () => deleteDeck(deckId), onSuccess: refreshDeck }),
  };
}
