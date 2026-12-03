import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Icon } from '../../components/Icon';
import { t } from '../../lib/strings';
import { getHistory } from './api';
import { entryText } from './labels';

const SHOWN = 3;
const DURATION_MS = 8000;

function markSeen(key: string, added: string) {
  const seen: string[] = JSON.parse(localStorage.getItem(key) ?? '[]');
  localStorage.setItem(key, JSON.stringify([...seen, ...added.split(' ')]));
}

/**
 * Avisa dos marcos novos. Como o capítulo, confere a cada troca de tela, e o
 * que já foi visto fica neste navegador.
 */
export function MilestoneToasts({ userId }: { userId: string }) {
  const { pathname } = useLocation();
  const query = useQuery({ queryKey: ['history'], queryFn: getHistory, staleTime: 0 });
  const { refetch } = query;
  const history = query.data?.history;
  const key = `milestones-seen:${userId}`;
  const [, setDismissed] = useState('');

  useEffect(() => {
    void refetch({ cancelRefetch: false });
  }, [pathname, refetch]);

  const stored = localStorage.getItem(key);
  const seen = new Set<string>(stored ? JSON.parse(stored) : []);
  // Primeira vez neste aparelho: nada é novidade.
  const fresh = stored === null ? [] : (history?.filter((e) => !seen.has(e.key)) ?? []);
  const freshKeys = fresh.map((e) => e.key).join(' ');

  useEffect(() => {
    if (!history) return;
    const last = localStorage.getItem(key);
    const keys = history.map((e) => e.key);
    // O que sumiu (teste descartado) sai da anotação e volta a avisar se for refeito.
    const kept = last === null ? keys : (JSON.parse(last) as string[]).filter((k) => keys.includes(k));
    localStorage.setItem(key, JSON.stringify(kept));
  }, [history, key]);

  const close = () => {
    markSeen(key, freshKeys);
    setDismissed(freshKeys);
  };

  useEffect(() => {
    if (!freshKeys) return;
    const timer = setTimeout(() => {
      markSeen(key, freshKeys);
      setDismissed(freshKeys);
    }, DURATION_MS);
    return () => clearTimeout(timer);
  }, [freshKeys, key]);

  return (
    <div role="status" className="fixed top-3 right-3 left-3 z-30 md:left-auto md:w-80">
      {fresh.length > 0 && (
        <div className="flex items-start gap-2 border-l-4 border-yellow bg-card p-3 shadow-lg">
          <Link to="/log" onClick={close} className="min-w-0 flex-1">
            {fresh.slice(0, SHOWN).map((e) => (
              <span key={e.key} className="block font-sub font-semibold break-words">
                {entryText(e)}
              </span>
            ))}
            {fresh.length > SHOWN && (
              <span className="block text-sm text-gray">{t.log.more(fresh.length - SHOWN)}</span>
            )}
          </Link>
          <button
            type="button"
            aria-label={t.log.close}
            onClick={close}
            className="flex size-11 shrink-0 items-center justify-center"
          >
            <Icon name="close" />
          </button>
        </div>
      )}
    </div>
  );
}
