import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getFavorites, listTags, setItemFavorite, setItemTags, setNodeFavorite } from './api';

export const tagsKey = ['tags'] as const;
export const favoritesKey = ['favorites'] as const;

export const useTagList = () => useQuery({ queryKey: tagsKey, queryFn: listTags });
export const useFavorites = () => useQuery({ queryKey: favoritesKey, queryFn: getFavorites });

/** Depois de mexer em tags ou favoritos de um item, atualiza tudo que os mostra. */
function useRefreshItem() {
  const qc = useQueryClient();
  return (itemId: string) =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['items', 'node'] }),
      // Página da nota (useNote); sem isso a estrela volta ao valor antigo.
      qc.invalidateQueries({ queryKey: ['item', itemId] }),
      qc.invalidateQueries({ queryKey: ['deck', itemId] }),
      qc.invalidateQueries({ queryKey: ['itemPage', itemId] }),
      qc.invalidateQueries({ queryKey: ['search'] }),
      qc.invalidateQueries({ queryKey: tagsKey }),
      qc.invalidateQueries({ queryKey: favoritesKey }),
    ]);
}

export function useSetItemTags(itemId: string) {
  const refresh = useRefreshItem();
  return useMutation({
    mutationFn: (names: string[]) => setItemTags(itemId, names),
    onSuccess: () => refresh(itemId),
  });
}

export function useItemFavorite(itemId: string) {
  const refresh = useRefreshItem();
  return useMutation({
    mutationFn: (favorite: boolean) => setItemFavorite(itemId, favorite),
    onSuccess: () => refresh(itemId),
  });
}

export function useNodeFavorite(nodeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (favorite: boolean) => setNodeFavorite(nodeId, favorite),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ['nodes'] }),
        qc.invalidateQueries({ queryKey: favoritesKey }),
      ]),
  });
}
