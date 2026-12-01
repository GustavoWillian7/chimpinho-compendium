import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/Button';
import { ApiError } from '../../lib/api';
import { itemPath } from '../../lib/paths';
import { t } from '../../lib/strings';
import { useTree } from '../tree/useTree';
import type { TopicNode } from '../tree/api';
import type { MoveNote, NoteSummary } from './api';
import { useNoteMutations, useNotes } from './useNotes';
import { FavoriteButton } from '../tags/FavoriteButton';
import { TagChips } from '../tags/TagChips';
import { useNodeFavorite } from '../tags/useTags';

type Mutations = ReturnType<typeof useNoteMutations>;

function findNode(nodes: TopicNode[], id: string): TopicNode | undefined {
  for (const n of nodes) {
    if (n.id === id) return n;
    const found = findNode(n.children, id);
    if (found) return found;
  }
  return undefined;
}

function flatten(nodes: TopicNode[], depth = 0): { node: TopicNode; depth: number }[] {
  return nodes.flatMap((node) => [{ node, depth }, ...flatten(node.children, depth + 1)]);
}

const iconButton = 'min-h-11 min-w-11 text-gray hover:text-yellow disabled:opacity-30';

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
  const busy = m.move.isPending || m.remove.isPending;

  return (
    <li className="border-b border-gray/30 last:border-b-0">
      <div className="flex items-center">
        <Link
          to={itemPath(note)}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 py-3 font-sub text-lg font-semibold hover:text-yellow"
        >
          {note.favorite && (
            <span aria-label={t.tags.favorite} className="text-yellow">
              ★
            </span>
          )}
          <span className="truncate">{note.title}</span>
          {note.type === 'flashcard_deck' && (
            <span className="shrink-0 rounded-panel border border-yellow/60 px-1.5 text-xs font-normal text-yellow uppercase">
              {t.decks.deck}
            </span>
          )}
        </Link>
        <button
          type="button"
          aria-label={`${t.notes.moveUp}: ${note.title}`}
          disabled={!prev || busy}
          onClick={() => prev && onMove(note.id, { beforeId: prev.id })}
          className={iconButton}
        >
          ↑
        </button>
        <button
          type="button"
          aria-label={`${t.notes.moveDown}: ${note.title}`}
          disabled={!next || busy}
          onClick={() => next && onMove(note.id, { afterId: next.id })}
          className={iconButton}
        >
          ↓
        </button>
        <button
          type="button"
          aria-label={`${t.notes.moveTo}: ${note.title}`}
          aria-expanded={moving}
          disabled={busy}
          onClick={() => setMoving(!moving)}
          className={iconButton}
        >
          ⇄
        </button>
        <button
          type="button"
          aria-label={`${t.notes.delete}: ${note.title}`}
          disabled={busy}
          onClick={() => {
            if (window.confirm(t.notes.confirmDelete(note.title))) m.remove.mutate(note.id);
          }}
          className="min-h-11 min-w-11 text-gray hover:text-white disabled:opacity-30"
        >
          ✕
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
  const node = tree.data ? findNode(tree.data, nodeId) : undefined;

  const create = (type: 'note' | 'flashcard_deck') =>
    m.create.mutate(
      { title: type === 'note' ? t.notes.untitled : t.decks.untitled, type },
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
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1">
          <h1 className="font-topic text-4xl tracking-wide break-words text-red uppercase">
            {node?.title ?? ''}
          </h1>
          {node && (
            <FavoriteButton
              favorite={node.favorite ?? false}
              title={node.title}
              onChange={(v) => nodeFavorite.mutateAsync(v)}
            />
          )}
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="ghost"
            onClick={() => create('flashcard_deck')}
            disabled={m.create.isPending}
          >
            {t.decks.newDeck}
          </Button>
          <Button onClick={() => create('note')} disabled={m.create.isPending}>
            {t.notes.newNote}
          </Button>
        </div>
      </div>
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
    </section>
  );
}
