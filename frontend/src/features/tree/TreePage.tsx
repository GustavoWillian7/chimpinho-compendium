import { Icon } from '../../components/Icon';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/Button';
import { useConfirm } from '../../components/ConfirmDialog';
import { t } from '../../lib/strings';
import { TodayPanel } from '../decks/TodayPanel';
import { FavoritesPanel } from '../tags/FavoritesPanel';
import type { TopicNode } from './api';
import { useTree, useTreeMutations } from './useTree';

type Mutations = ReturnType<typeof useTreeMutations>;

function TitleForm({
  initial = '',
  busy,
  onSubmit,
  onCancel,
}: {
  initial?: string;
  busy: boolean;
  onSubmit: (title: string) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(initial);
  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const trimmed = title.trim();
    if (trimmed && !busy) onSubmit(trimmed);
  };
  return (
    <form onSubmit={submit} className="flex gap-2 py-1">
      <input
        autoFocus
        aria-label={t.tree.topicName}
        value={title}
        maxLength={255}
        onChange={(e) => setTitle(e.target.value)}
        className="min-h-11 min-w-0 flex-1 rounded-panel border border-gray/40 bg-black px-3 focus:border-yellow"
      />
      <Button type="submit" disabled={busy}>
        {t.save}
      </Button>
      <Button type="button" variant="ghost" onClick={onCancel}>
        {t.cancel}
      </Button>
    </form>
  );
}

function TreeItem({ node, depth, m }: { node: TopicNode; depth: number; m: Mutations }) {
  const [open, setOpen] = useState(true);
  const [mode, setMode] = useState<'idle' | 'rename' | 'child'>('idle');
  const { confirm, dialog } = useConfirm();
  const hasChildren = node.children.length > 0;
  const deleting = m.remove.isPending && m.remove.variables === node.id;
  const titleClass = depth === 0 ? 'text-xl font-bold' : 'text-lg';

  return (
    <li>
      {dialog}
      <div
        aria-busy={deleting}
        className={`group mb-1 flex items-center gap-1 bg-row/70 focus-within:bg-row hover:bg-row ${
          deleting ? 'pointer-events-none opacity-50' : ''
        }`}
        style={{ paddingLeft: depth * 16 }}
      >
        {hasChildren ? (
          <button
            type="button"
            aria-label={open ? t.tree.collapse : t.tree.expand}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="min-h-11 w-8 text-gray"
          >
            {open ? '▾' : '▸'}
          </button>
        ) : (
          <span aria-hidden className="w-8 text-center text-gray">
            <Icon name="note" />
          </span>
        )}
        {mode === 'rename' ? (
          <div className="flex-1">
            <TitleForm
              initial={node.title}
              busy={m.rename.isPending}
              onCancel={() => setMode('idle')}
              onSubmit={(title) =>
                m.rename.mutate({ id: node.id, title }, { onSuccess: () => setMode('idle') })
              }
            />
          </div>
        ) : (
          <>
            <Link
              to={`/topics/${node.id}`}
              className={`min-h-11 flex-1 truncate py-2 font-sub hover:text-yellow ${titleClass}`}
            >
              {node.title}
            </Link>
            {deleting && <span className="text-sm text-yellow">{t.deleting}</span>}
            <span className="flex [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100">
              <button
                type="button"
                aria-label={`${t.tree.newChild}: ${node.title}`}
                onClick={() => {
                  setOpen(true);
                  setMode('child');
                }}
                className="min-h-11 min-w-11 text-gray hover:text-yellow"
              >
                <Icon name="plus" />
              </button>
              <button
                type="button"
                aria-label={`${t.tree.rename}: ${node.title}`}
                onClick={() => setMode('rename')}
                className="min-h-11 min-w-11 text-gray hover:text-yellow"
              >
                <Icon name="edit" />
              </button>
              <button
                type="button"
                aria-label={`${t.tree.delete}: ${node.title}`}
                disabled={deleting}
                onClick={async () => {
                  if (await confirm(t.tree.confirmDelete(node.title))) m.remove.mutate(node.id);
                }}
                className="min-h-11 min-w-11 text-gray hover:text-white"
              >
                <Icon name="close" />
              </button>
            </span>
          </>
        )}
      </div>
      {mode === 'child' && (
        <div style={{ paddingLeft: (depth + 1) * 16 + 32 }}>
          <TitleForm
            busy={m.create.isPending}
            onCancel={() => setMode('idle')}
            onSubmit={(title) =>
              m.create.mutate({ title, parentId: node.id }, { onSuccess: () => setMode('idle') })
            }
          />
        </div>
      )}
      {open && hasChildren && (
        <ul>
          {node.children.map((c) => (
            <TreeItem key={c.id} node={c} depth={depth + 1} m={m} />
          ))}
        </ul>
      )}
    </li>
  );
}

export function TreePage() {
  const { data, isPending, isError } = useTree();
  const m = useTreeMutations();
  const [adding, setAdding] = useState(false);

  return (
    <section className="flex flex-col gap-4">
      <TodayPanel />
      <FavoritesPanel />
      <div className="ink-panel flex flex-col gap-4 p-4 sm:p-8">
        <h1 className="title-frame mx-1 py-3 text-center font-topic text-4xl tracking-wide uppercase">
          {t.tree.title}
        </h1>
        <Button variant="ghost" className="self-end" onClick={() => setAdding(true)}>
          {t.tree.newTopic}
        </Button>
        {adding && (
          <TitleForm
            busy={m.create.isPending}
            onCancel={() => setAdding(false)}
            onSubmit={(title) =>
              m.create.mutate({ title, parentId: null }, { onSuccess: () => setAdding(false) })
            }
          />
        )}
        {isPending && <p className="text-gray">{t.loading}</p>}
        {isError && (
          <p role="alert" className="text-yellow">
            {t.auth.generic}
          </p>
        )}
        {data && data.length === 0 && !adding && (
          <p className="font-text text-gray">{t.tree.empty}</p>
        )}
        {data && data.length > 0 && (
          <ul className="border-y border-gray/50 py-2">
            {data.map((n) => (
              <TreeItem key={n.id} node={n} depth={0} m={m} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
