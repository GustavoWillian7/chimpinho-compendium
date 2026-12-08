import { useQuery } from '@tanstack/react-query';
import { useId } from 'react';
import { Link } from 'react-router-dom';
import { itemKind, itemPath } from '../../lib/paths';
import { t } from '../../lib/strings';
import { getBacklinks } from './api';

export const backlinksKey = (id: string) => ['backlinks', id] as const;

/** Painel "Mencionada em": itens que citam este com [[...]]. */
export function Backlinks({ itemId, deck = false }: { itemId: string; deck?: boolean }) {
  const headingId = useId();
  const query = useQuery({ queryKey: backlinksKey(itemId), queryFn: () => getBacklinks(itemId) });

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2 border-t border-gray/30 pt-4">
      <h2 id={headingId} className="font-sub text-lg font-semibold tracking-wide text-gray uppercase">
        {t.itemLinks.mentionedIn(deck)}
        {query.data && query.data.length > 0 && ` (${query.data.length})`}
      </h2>
      {query.isPending && <p className="text-gray">{t.loading}</p>}
      {query.isError && <p className="text-yellow">{t.itemLinks.mentionsError}</p>}
      {query.data?.length === 0 && <p className="font-text text-gray">{t.itemLinks.noMentions(deck)}</p>}
      {query.data && query.data.length > 0 && (
        <ul className="flex flex-col">
          {query.data.map((b) => (
            <li key={b.id}>
              <Link
                to={itemPath(b)}
                className="flex min-h-11 flex-col justify-center py-1 hover:text-yellow"
              >
                <span className="font-sub font-semibold">{b.title.trim() || t.notes.untitled}</span>
                <span className="text-sm text-gray">
                  {itemKind(b.type)} · {b.nodeTitle}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
