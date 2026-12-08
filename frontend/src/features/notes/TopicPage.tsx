import { Icon } from '../../components/Icon';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/Button';
import { useConfirm } from '../../components/ConfirmDialog';
import { ApiError } from '../../lib/api';
import { inputClass } from '../../components/TitleEditor';
import { itemPath, type ItemType } from '../../lib/paths';
import { t } from '../../lib/strings';
import { hostname, normalizeUrl, safeHref } from '../../lib/url';
import { useTree } from '../tree/useTree';
import { findNode, type TopicNode } from '../tree/api';
import type { MoveNote, NewItem, NoteSummary } from './api';
import { useNoteMutations, useNotes } from './useNotes';
import { TopicSummary } from './TopicSummary';
import { FavoriteButton } from '../tags/FavoriteButton';
import { TagChips } from '../tags/TagChips';
import { useNodeFavorite } from '../tags/useTags';

type Mutations = ReturnType<typeof useNoteMutations>;

function flatten(nodes: TopicNode[], depth = 0): { node: TopicNode; depth: number }[] {
  return nodes.flatMap((node) => [{ node, depth }, ...flatten(node.children, depth + 1)]);
}

const iconButton = 'min-h-11 min-w-11 text-gray hover:text-yellow disabled:opacity-30';
const badge =
  'shrink-0 rounded-panel border border-yellow/60 px-1.5 text-xs font-normal text-yellow uppercase';

/** URL + título opcional (sem título, usa o domínio). Fica no tópico ao salvar. */
function NewLinkForm({
  busy,
  onSubmit,
  onCancel,
}: {
  busy: boolean;
  onSubmit: (item: NewItem) => Promise<unknown>;
  onCancel: () => void;
}) {
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [invalid, setInvalid] = useState(false);

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const href = safeHref(normalizeUrl(url));
    if (!href) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    onSubmit({
      type: 'link',
      title: title.trim() || hostname(href),
      content: { type: 'link', url: href },
    }).catch(() => setInvalid(true));
  };

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-3 rounded-panel border border-gray/30 bg-panel p-3"
    >
      <label className="flex flex-col gap-1">
        <span className="text-sm text-gray">{t.links.url}</span>
        <input
          autoFocus
          type="text"
          inputMode="url"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="https://"
          value={url}
          maxLength={2048}
          onChange={(e) => setUrl(e.target.value)}
          className={inputClass}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-sm text-gray">{t.links.title}</span>
        <input
          value={title}
          maxLength={255}
          onChange={(e) => setTitle(e.target.value)}
          className={inputClass}
        />
      </label>
      {invalid && (
        <p role="alert" className="text-yellow">
          {t.links.invalidUrl}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={!url.trim() || busy}>
          {t.links.create}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t.cancel}
        </Button>
      </div>
    </form>
  );
}

function MoveForm({
  topics,
  currentId,
  onSubmit,
  onCancel,
}: {
  topics: TopicNode[];
  currentId: string;
  onSubmit: (nodeId: string) => void;
  onCancel: () => void;
}) {
  const options = flatten(topics).filter((o) => o.node.id !== currentId);
  const [target, setTarget] = useState(options[0]?.node.id ?? '');
  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    if (target) onSubmit(target);
  };
  return (
    <form onSubmit={submit} className="flex flex-wrap gap-2 pb-3">
      <select
        autoFocus
        aria-label={t.notes.destination}
        value={target}
        onChange={(e) => setTarget(e.target.value)}
        className="min-h-11 min-w-0 flex-1 rounded-panel border border-gray/40 bg-black px-3 focus:border-yellow"
      >
        {options.map(({ node, depth }) => (
          <option key={node.id} value={node.id}>
            {'  '.repeat(depth) + node.title}
          </option>
        ))}
      </select>
      <Button type="submit" disabled={!target}>
        {t.notes.move}
      </Button>
      <Button type="button" variant="ghost" onClick={onCancel}>
        {t.cancel}
      </Button>
    </form>
  );
}

function NoteRow({
  note,
  prev,
  next,
  topics,
  m,
  onMove,
}: {
  note: NoteSummary;
  prev?: NoteSummary;
  next?: NoteSummary;
  topics: TopicNode[];
  m: Mutations;
  onMove: (id: string, to: MoveNote) => void;
}) {
  const [moving, setMoving] = useState(false);
  const { confirm, dialog } = useConfirm();
  const busy = m.move.isPending || m.remove.isPending;
  const deleting = m.remove.isPending && m.remove.variables === note.id;

  return (
    <li
      aria-busy={deleting}
      className={`border-b border-gray/30 last:border-b-0 ${deleting ? 'pointer-events-none opacity-50' : ''}`}
    >
      {dialog}
      <div className="flex flex-wrap items-center justify-end">
        <Link
          to={itemPath(note)}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 py-3 max-sm:basis-full font-sub text-lg font-semibold hover:text-yellow"
        >
          {note.favorite && (
            <span aria-label={t.tags.favorite} className="text-yellow">
              <Icon name="star" filled />
            </span>
          )}
          <span className="truncate">{note.title}</span>
          {deleting && <span className="text-sm font-normal text-yellow">{t.deleting}</span>}
          {note.type === 'flashcard_deck' && <span className={badge}>{t.decks.deck}</span>}
          {note.type === 'checklist' && note.progress && (
            <span
              className={badge}
              aria-label={`${t.checklists.kind}: ${t.checklists.progress(note.progress.done, note.progress.total)}`}
            >
              <Icon name="checklist" /> {note.progress.done}/{note.progress.total}
            </span>
          )}
          {note.type === 'link' && note.url && (
            <span className="truncate text-sm font-normal text-gray">{hostname(note.url)}</span>
          )}
        </Link>
        {note.type === 'link' && safeHref(note.url) && (
          <a
            href={safeHref(note.url)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t.links.openIn(hostname(note.url ?? ''))}
            className="flex min-h-11 min-w-11 items-center justify-center text-gray hover:text-yellow"
          >
            <Icon name="link" />
          </a>
        )}
        <button
          type="button"
          aria-label={`${t.notes.moveUp}: ${note.title}`}
          disabled={!prev || busy}
          onClick={() => prev && onMove(note.id, { beforeId: prev.id })}
          className={iconButton}
        >
          <Icon name="up" />
        </button>
        <button
          type="button"
          aria-label={`${t.notes.moveDown}: ${note.title}`}
          disabled={!next || busy}
          onClick={() => next && onMove(note.id, { afterId: next.id })}
          className={iconButton}
        >
          <Icon name="down" />
        </button>
        <button
          type="button"
          aria-label={`${t.notes.moveTo}: ${note.title}`}
          aria-expanded={moving}
          disabled={busy}
          onClick={() => setMoving(!moving)}
          className={iconButton}
        >
          <Icon name="move" />
        </button>
        <button
          type="button"
          aria-label={`${t.notes.delete}: ${note.title}`}
          disabled={busy}
          onClick={async () => {
            if (await confirm(t.notes.confirmDelete(note.title))) m.remove.mutate(note.id);
          }}
          className="min-h-11 min-w-11 text-gray hover:text-white disabled:opacity-30"
        >
          <Icon name="close" />
        </button>
      </div>
      {note.tags.length > 0 && (
        <div className="pb-2">
          <TagChips tags={note.tags} />
        </div>
      )}
      {moving && (
        <MoveForm
          topics={topics}
          currentId={note.nodeId}
          onCancel={() => setMoving(false)}
          onSubmit={(nodeId) => {
            setMoving(false);
            onMove(note.id, { nodeId });
          }}
        />
      )}
    </li>
  );
}

export function TopicPage() {
  const { nodeId = '' } = useParams();
  const navigate = useNavigate();
  const tree = useTree();
  const notes = useNotes(nodeId);
  const m = useNoteMutations(nodeId);
  const nodeFavorite = useNodeFavorite(nodeId);
  const [error, setError] = useState<string | null>(null);
  const [addingLink, setAddingLink] = useState(false);
  const node = tree.data ? findNode(tree.data, nodeId) : undefined;

  const untitled: Record<Exclude<ItemType, 'link'>, string> = {
    note: t.notes.untitled,
    flashcard_deck: t.decks.untitled,
    checklist: t.checklists.untitled,
  };
  const create = (type: Exclude<ItemType, 'link'>) =>
    m.create.mutate(
      { title: untitled[type], type },
      { onSuccess: (item) => navigate(itemPath(item)) },
    );

  const move = (id: string, to: MoveNote) => {
    setError(null);
    m.move.mutate(
      { id, to },
      {
        onError: (e) =>
          setError(
            e instanceof ApiError && e.code === 'node_archived'
              ? t.notes.archivedTarget
              : t.notes.actionError,
          ),
      },
    );
  };

  if (tree.data && !node) return <p className="text-gray">{t.notes.notFound}</p>;

  return (
    <section className="flex flex-col gap-4">
      <Link to="/" className="min-h-11 py-2 text-gray hover:text-yellow">
        ← {t.notes.backToTopics}
      </Link>
      <div className="flex min-w-0 items-center gap-1 border-b-2 border-gray/60 pb-3">
        <h1 className="min-w-0 font-topic text-4xl tracking-wide break-words uppercase">
          {node?.title ?? ''}
        </h1>
        {node && (
          <FavoriteButton
            favorite={node.favorite ?? false}
            title={node.title}
            onChange={(v) => nodeFavorite.mutateAsync(v)}
          />
        )}
        {notes.data?.some((n) => n.type === 'note') && (
          <Link
            to={`/topics/${nodeId}/diary`}
            className="ml-auto flex min-h-11 shrink-0 items-center gap-2 rounded-panel px-3 font-sub font-semibold tracking-wide [font-variant-caps:small-caps] hover:bg-row hover:text-yellow"
          >
            <Icon name="note" />
            {t.diary.open}
          </Link>
        )}
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[18rem_1fr] lg:gap-12">
        {notes.data ? <TopicSummary notes={notes.data} /> : <div />}
        <div className="flex min-w-0 flex-col gap-4">
          {notes.isPending && <p className="text-gray">{t.loading}</p>}
          {(notes.isError || error || m.remove.isError) && (
            <p role="alert" className="text-yellow">
              {error ?? (notes.isError ? t.auth.generic : t.notes.actionError)}
            </p>
          )}
          {notes.data && notes.data.length === 0 && (
            <p className="font-text text-gray">{t.notes.empty}</p>
          )}
          {notes.data && notes.data.length > 0 && (
            <ul className="border-y border-gray/30">
              {notes.data.map((n, i, all) => (
                <NoteRow
                  key={n.id}
                  note={n}
                  prev={all[i - 1]}
                  next={all[i + 1]}
                  topics={tree.data ?? []}
                  m={m}
                  onMove={move}
                />
              ))}
            </ul>
          )}
        </div>
      </div>
      {addingLink && (
        <NewLinkForm
          busy={m.create.isPending}
          onCancel={() => setAddingLink(false)}
          onSubmit={(item) => m.create.mutateAsync(item).then(() => setAddingLink(false))}
        />
      )}
      <div className="flex flex-wrap justify-end gap-2 border-t-2 border-gray/60 pt-3">
        <Button
          variant="ghost"
          onClick={() => create('flashcard_deck')}
          disabled={m.create.isPending}
        >
          {t.decks.newDeck}
        </Button>
        <Button variant="ghost" onClick={() => create('checklist')} disabled={m.create.isPending}>
          {t.checklists.newChecklist}
        </Button>
        <Button
          variant="ghost"
          aria-expanded={addingLink}
          onClick={() => setAddingLink(!addingLink)}
        >
          {t.links.newLink}
        </Button>
        <Button variant="ghost" onClick={() => create('note')} disabled={m.create.isPending}>
          {t.notes.newNote}
        </Button>
      </div>
    </section>
  );
}
