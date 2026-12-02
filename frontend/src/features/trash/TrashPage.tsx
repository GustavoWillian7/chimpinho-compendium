import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/Button';
import { useConfirm } from '../../components/ConfirmDialog';
import { itemKind } from '../../lib/paths';
import { t } from '../../lib/strings';
import { emptyTrash, listTrash, removeEntry, restoreEntry, type TrashEntry } from './api';

const DAY_MS = 24 * 60 * 60 * 1000;

const kindLabel = (e: TrashEntry) => {
  if (e.kind === 'node') return t.tags.topic;
  if (e.kind === 'card') return t.trash.card;
  return itemKind(e.type ?? 'note');
};

export function TrashPage() {
  const qc = useQueryClient();
  const trash = useQuery({ queryKey: ['trash'], queryFn: listTrash, staleTime: 0 });
  const { confirm, dialog } = useConfirm();
  // Restaurar mexe em árvore, listas, busca, favoritos e revisão: recarrega tudo.
  const refresh = () => qc.invalidateQueries();
  const restore = useMutation({ mutationFn: restoreEntry, onSettled: refresh });
  const remove = useMutation({ mutationFn: removeEntry, onSettled: refresh });
  const empty = useMutation({ mutationFn: emptyTrash, onSettled: refresh });
  const busy = restore.isPending || remove.isPending || empty.isPending;
  const failed = trash.isError || restore.isError || remove.isError || empty.isError;
  const entries = trash.data;

  return (
    <section className="flex flex-col gap-4">
      {dialog}
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-topic text-4xl tracking-wide text-red uppercase">{t.trash.title}</h1>
        {entries && entries.length > 0 && (
          <Button
            variant="ghost"
            disabled={busy}
            onClick={async () => {
              if (await confirm(t.trash.confirmEmpty)) empty.mutate();
            }}
          >
            {t.trash.empty}
          </Button>
        )}
      </div>
      <p className="font-text text-gray">{t.trash.hint}</p>
      {trash.isPending && <p className="text-gray">{t.loading}</p>}
      {failed && (
        <p role="alert" className="text-yellow">
          {t.auth.generic}
        </p>
      )}
      {entries && entries.length === 0 && <p className="font-text text-gray">{t.trash.nothing}</p>}
      {entries && entries.length > 0 && (
        <ul className="divide-y divide-gray/30 border-y border-gray/30">
          {entries.map((e) => {
            const days = Math.max(
              1,
              Math.ceil((Date.parse(e.expiresAt) - trash.dataUpdatedAt) / DAY_MS),
            );
            return (
              <li key={`${e.kind}-${e.id}`} className="flex flex-wrap items-center gap-2 py-2">
                <div className="min-w-0 flex-1 basis-52">
                  <p className="truncate font-sub text-lg font-semibold">{e.title}</p>
                  <p className="text-sm text-gray">
                    {[kindLabel(e), e.location && t.trash.from(e.location), t.trash.daysLeft(days)]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  {e.blockedBy !== null && (
                    <p className="text-sm text-yellow">{t.trash.blocked(e.blockedBy)}</p>
                  )}
                </div>
                <Button
                  variant="ghost"
                  disabled={busy || e.blockedBy !== null}
                  aria-label={`${t.trash.restore}: ${e.title}`}
                  onClick={() => restore.mutate(e)}
                >
                  {t.trash.restore}
                </Button>
                <Button
                  variant="ghost"
                  disabled={busy}
                  aria-label={`${t.trash.remove}: ${e.title}`}
                  onClick={async () => {
                    if (await confirm(t.trash.confirmRemove(e.title, e.kind === 'node')))
                      remove.mutate(e);
                  }}
                >
                  {t.trash.remove}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
