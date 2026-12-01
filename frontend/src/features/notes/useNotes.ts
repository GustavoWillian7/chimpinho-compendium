import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createNote, deleteNote, getNote, listNotes, moveNote, type MoveNote } from './api';

export const notesKey = (nodeId: string) => ['items', 'node', nodeId] as const;

export const useNotes = (nodeId: string) =>
  useQuery({ queryKey: notesKey(nodeId), queryFn: () => listNotes(nodeId) });

// gcTime 0: o editor inicia a partir do que foi buscado; cache velho mostraria texto desatualizado.
export const useNote = (id: string) =>
  useQuery({ queryKey: ['item', id], queryFn: () => getNote(id), gcTime: 0 });

export function useNoteMutations(nodeId: string) {
  const qc = useQueryClient();
  const onSuccess = () => qc.invalidateQueries({ queryKey: notesKey(nodeId) });
  return {
    create: useMutation({
      mutationFn: (v: { title: string; type?: 'note' | 'flashcard_deck' }) =>
        createNote(nodeId, v.title, v.type),
      onSuccess,
    }),
    remove: useMutation({ mutationFn: (id: string) => deleteNote(id), onSuccess }),
    // Mover para outro tópico mexe em duas listas: invalida todas.
    move: useMutation({
      mutationFn: ({ id, to }: { id: string; to: MoveNote }) => moveNote(id, to),
      onSuccess: () => qc.invalidateQueries({ queryKey: ['items', 'node'] }),
    }),
  };
}
