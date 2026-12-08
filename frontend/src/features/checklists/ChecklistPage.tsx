import { Icon } from '../../components/Icon';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/Button';
import { useConfirm } from '../../components/ConfirmDialog';
import { inputClass, TitleEditor } from '../../components/TitleEditor';
import { t } from '../../lib/strings';
import { useOffline } from '../../lib/offline/sync';
import { FavoriteButton } from '../tags/FavoriteButton';
import { TagEditor } from '../tags/TagEditor';
import { useItemFavorite } from '../tags/useTags';
import {
  deleteChecklist,
  getChecklist,
  MAX_ENTRY_LENGTH,
  newEntryId,
  updateChecklist,
  type Checklist,
  type ChecklistEntry,
} from './api';

const pageKey = (id: string) => ['itemPage', id] as const;

/** Atualiza o que mostra a checklist fora desta página (lista do tópico, busca, favoritos). */
function useRefreshLists() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['items', 'node'] }),
      qc.invalidateQueries({ queryKey: ['search'] }),
      qc.invalidateQueries({ queryKey: ['favorites'] }),
    ]);
}

/**
 * Salva a lista inteira, uma requisição por vez: se mudar de novo durante o envio,
 * manda só o estado mais recente quando o anterior terminar.
 */
function useEntriesSaver(id: string) {
  const refresh = useRefreshLists();
  const pending = useRef<ChecklistEntry[] | null>(null);
  const inFlight = useRef(false);
  const [failed, setFailed] = useState(false);

  const flush = async () => {
    if (inFlight.current || !pending.current) return;
    inFlight.current = true;
    const entries = pending.current;
    pending.current = null;
    try {
      await updateChecklist(id, { content: { type: 'checklist', entries } });
      setFailed(false);
      void refresh();
    } catch {
      setFailed(true);
    } finally {
      inFlight.current = false;
      if (pending.current) void flush();
    }
  };

  const save = (entries: ChecklistEntry[]) => {
    pending.current = entries;
    void flush();
  };

  return { save, failed };
}

function EntryRow({
  entry,
  onChange,
  onDelete,
}: {
  entry: ChecklistEntry;
  onChange: (e: ChecklistEntry) => void;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(entry.text);

  if (editing) {
    const submit = (ev: FormEvent) => {
      ev.preventDefault();
      if (!draft.trim()) return;
      onChange({ ...entry, text: draft.trim() });
      setEditing(false);
    };
    return (
      <li className="border-b border-gray/30 py-2 last:border-b-0">
        <form onSubmit={submit} className="flex flex-wrap gap-2">
          <input
            autoFocus
            aria-label={t.checklists.entryText}
            value={draft}
            maxLength={MAX_ENTRY_LENGTH}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setEditing(false)}
            className={`${inputClass} min-w-0 flex-1`}
          />
          <Button type="submit" disabled={!draft.trim()}>
            {t.save}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
            {t.cancel}
          </Button>
        </form>
      </li>
    );
  }

  return (
    <li className="flex items-center gap-1 border-b border-gray/30 last:border-b-0">
      <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 py-2">
        <input
          type="checkbox"
          checked={entry.done}
          onChange={(e) => onChange({ ...entry, done: e.target.checked })}
          className="size-5 shrink-0 accent-red"
        />
        <span
          className={`font-text break-words ${entry.done ? 'text-gray line-through' : 'text-white'}`}
        >
          {entry.text}
        </span>
      </label>
      <button
        type="button"
        aria-label={`${t.checklists.editEntry}: ${entry.text}`}
        onClick={() => {
          setDraft(entry.text);
          setEditing(true);
        }}
        className="min-h-11 min-w-11 text-gray hover:text-yellow"
      >
        <Icon name="edit" />
      </button>
      <button
        type="button"
        aria-label={`${t.checklists.deleteEntry}: ${entry.text}`}
        onClick={onDelete}
        className="min-h-11 min-w-11 text-gray hover:text-white"
      >
        <Icon name="close" />
      </button>
    </li>
  );
}

function AddEntryForm({ onAdd }: { onAdd: (text: string) => void }) {
  const [text, setText] = useState('');
  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    if (!text.trim()) return;
    onAdd(text.trim());
    setText('');
  };
  return (
    <form onSubmit={submit} className="flex gap-2">
      <input
        aria-label={t.checklists.newEntry}
        placeholder={t.checklists.newEntry}
        value={text}
        maxLength={MAX_ENTRY_LENGTH}
        onChange={(e) => setText(e.target.value)}
        className={`${inputClass} min-w-0 flex-1`}
      />
      <Button type="submit" disabled={!text.trim()}>
        {t.checklists.add}
      </Button>
    </form>
  );
}

function ChecklistEditor({ checklist }: { checklist: Checklist }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const refresh = useRefreshLists();
  const favorite = useItemFavorite(checklist.id);
  const [entries, setEntries] = useState(checklist.content.entries);
  const { save, failed } = useEntriesSaver(checklist.id);
  const { confirm, dialog } = useConfirm();
  const offline = useOffline();

  const rename = useMutation({
    mutationFn: (title: string) => updateChecklist(checklist.id, { title }),
    onSuccess: () =>
      Promise.all([qc.invalidateQueries({ queryKey: pageKey(checklist.id) }), refresh()]),
  });
  const remove = useMutation({
    mutationFn: () => deleteChecklist(checklist.id),
    onSuccess: () => {
      void refresh();
      navigate(`/topics/${checklist.nodeId}`);
    },
  });

  const commit = (next: ChecklistEntry[]) => {
    setEntries(next);
    save(next);
  };

  const done = entries.filter((e) => e.done).length;
  const total = entries.length;
  const complete = total > 0 && done === total;

  return (
    <section className="flex flex-col gap-5">
      {dialog}
      <Link
        to={`/topics/${checklist.nodeId}`}
        className="min-h-11 py-2 text-gray hover:text-yellow"
      >
        ← {t.notes.back}
      </Link>
      {/* Sem conexão: tudo abaixo fica desativado (só leitura). */}
      <fieldset disabled={offline} className="flex min-w-0 flex-col gap-5">
        <div className="flex items-start gap-1">
          <div className="min-w-0 flex-1">
            <TitleEditor
              title={checklist.title}
              renameLabel={t.checklists.rename}
              inputLabel={t.checklists.checklistTitle}
              onSave={(title) => rename.mutate(title)}
            />
          </div>
          <FavoriteButton
            favorite={checklist.favorite}
            title={checklist.title}
            onChange={(v) => favorite.mutateAsync(v)}
          />
        </div>
        <TagEditor key={checklist.id} itemId={checklist.id} tags={checklist.tags} />

        <div className="flex flex-col gap-2 border-y border-gray/30 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-gray">
              {t.checklists.progress(done, total)}
              {complete && (
                <span role="status" className="ml-2 font-semibold text-yellow">
                  {t.checklists.complete}
                </span>
              )}
            </p>
            <Button
              variant="ghost"
              disabled={done === 0}
              onClick={async () => {
                if (await confirm(t.checklists.confirmReset)) {
                  commit(entries.map((e) => ({ ...e, done: false })));
                }
              }}
            >
              {t.checklists.reset}
            </Button>
          </div>
          <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-gray/30">
            <div
              className="h-full bg-red transition-[width]"
              style={{ width: `${total === 0 ? 0 : (done / total) * 100}%` }}
            />
          </div>
        </div>

        {failed && (
          <p role="alert" className="text-yellow">
            {t.checklists.saveError}
          </p>
        )}

        {entries.length === 0 ? (
          <p className="font-text text-gray">{t.checklists.empty}</p>
        ) : (
          <ul className="border-y border-gray/30">
            {entries.map((entry) => (
              <EntryRow
                key={entry.id}
                entry={entry}
                onChange={(changed) =>
                  commit(entries.map((e) => (e.id === changed.id ? changed : e)))
                }
                onDelete={() => commit(entries.filter((e) => e.id !== entry.id))}
              />
            ))}
          </ul>
        )}

        <AddEntryForm
          onAdd={(text) => commit([...entries, { id: newEntryId(), text, done: false }])}
        />

        <div className="flex justify-end border-t border-gray/30 pt-4">
          <Button
            variant="ghost"
            disabled={remove.isPending}
            onClick={async () => {
              if (await confirm(t.checklists.confirmDelete(checklist.title))) remove.mutate();
            }}
          >
            {t.checklists.delete}
          </Button>
        </div>
      </fieldset>
    </section>
  );
}

export function ChecklistPage() {
  const { id = '' } = useParams();
  // gcTime 0: a lista local nasce do que foi buscado; cache velho mostraria marcações antigas.
  const query = useQuery({ queryKey: pageKey(id), queryFn: () => getChecklist(id), gcTime: 0 });
  if (query.isPending) return <p className="text-gray">{t.loading}</p>;
  if (query.isError || query.data.type !== 'checklist') {
    return <p className="text-gray">{t.notes.notFound}</p>;
  }
  return <ChecklistEditor key={query.data.id} checklist={query.data} />;
}
