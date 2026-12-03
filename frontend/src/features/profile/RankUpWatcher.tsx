import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { getProgress } from './api';
import { Chapter } from './Chapter';

/**
 * Mostra o capítulo quando a patente sobe. Confere a cada troca de tela, para
 * não interromper uma revisão. A última patente vista fica neste navegador:
 * cada aparelho mostra o capítulo uma vez.
 */
export function RankUpWatcher({ userId }: { userId: string }) {
  const { pathname } = useLocation();
  const progress = useQuery({ queryKey: ['progress'], queryFn: getProgress, staleTime: 0 });
  const { refetch } = progress;
  const rank = progress.data?.rankIndex;
  const key = `rank-seen:${userId}`;
  const [, setDismissed] = useState<number | null>(null);

  useEffect(() => {
    // Sem cancelar o pedido em andamento: na abertura ele já está a caminho.
    void refetch({ cancelRefetch: false });
  }, [pathname, refetch]);

  const seen = localStorage.getItem(key);

  useEffect(() => {
    if (rank === undefined) return;
    const last = localStorage.getItem(key);
    // Primeira vez neste aparelho: só anota, sem comemorar o que é antigo.
    // Se a patente caiu (teste descartado), volta a anotação para comemorar de novo depois.
    if (last === null || rank < Number(last)) localStorage.setItem(key, String(rank));
  }, [rank, key]);

  if (rank === undefined || seen === null || rank <= Number(seen)) return null;
  const close = () => {
    localStorage.setItem(key, String(rank));
    setDismissed(rank);
  };
  return <Chapter rankIndex={rank} onClose={close} />;
}
