import { Icon, type IconName } from '../../components/Icon';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../../components/Button';
import { inputClass } from '../../components/TitleEditor';
import { itemPath, type ItemType } from '../../lib/paths';
import { t } from '../../lib/strings';
import { hostname, normalizeUrl, safeHref } from '../../lib/url';
import { createNote } from '../notes/api';
import { createNode, type TopicNode } from '../tree/api';
import { useTree } from '../tree/useTree';

type Kind = ItemType | 'topic';

const KINDS: { kind: Kind; icon: IconName }[] = [
  { kind: 'note', icon: 'note' },
  { kind: 'flashcard_deck', icon: 'cards' },
  { kind: 'checklist', icon: 'checklist' },
  { kind: 'link', icon: 'link' },
  { kind: 'topic', icon: 'star' },
];

const flatten = (nodes: TopicNode[], depth = 0): { id: string; label: string }[] =>
  nodes.flatMap((n) => [
    { id: n.id, label: '  '.repeat(depth) + n.title },
    ...flatten(n.children, depth + 1),
  ]);

/** As cinco opções em círculo; as teclas 1 a 5 escolhem direto. */
function Wheel({ onPick }: { onPick: (kind: Kind) => void }) {
  return (
    <ul className="relative size-72">
      {KINDS.map(({ kind, icon }, i) => {
        const angle = (i / KINDS.length) * 2 * Math.PI - Math.PI / 2;
        return (
          <li
            key={kind}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{
              left: `${50 + 36 * Math.cos(angle)}%`,
              top: `${50 + 36 * Math.sin(angle)}%`,
            }}
          >
            <button
              type="button"
              autoFocus={i === 0}
              onClick={() => onPick(kind)}
              className="flex size-20 flex-col items-center justify-center rounded-full border-2 border-gray/40 bg-black font-sub text-sm font-semibold hover:border-yellow hover:text-yellow focus-visible:border-yellow focus-visible:text-yellow"
            >
              <span aria-hidden className="text-xl">
                <Icon name={icon} />
              </span>
              {t.quick.kinds[kind]}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function CreateForm({
  kind,
  currentTopic,
  onBack,
  onDone,
}: {
  kind: Kind;
  currentTopic: string | null;
  onBack: () => void;
  onDone: () => void;
}) {
  const tree = useTree();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [chosen, setChosen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const topics = flatten(tree.data ?? []);
  const isTopic = kind === 'topic';
  const current = topics.some((o) => o.id === currentTopic) ? currentTopic : null;
  // Tópico novo pode ficar na raiz (""); item precisa de um tópico.
  const target = chosen ?? current ?? (isTopic ? '' : (topics[0]?.id ?? ''));
  const noTopics = !isTopic && tree.data !== undefined && topics.length === 0;

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    setError(null);
    const name = title.trim();
    const href = kind === 'link' ? safeHref(normalizeUrl(url)) : undefined;
    if (kind === 'link' && !href) return setError(t.links.invalidUrl);
    setBusy(true);
    try {
      let path: string;
      if (kind === 'topic') {
        const node = (await createNode(name, target || null)) as { id: string };
        path = `/topics/${node.id}`;
      } else {
        const untitled = {
          note: t.notes.untitled,
          flashcard_deck: t.decks.untitled,
          checklist: t.checklists.untitled,
          link: href ? hostname(href) : '',
        }[kind];
        const item = await createNote(target, {
          type: kind,
          title: name || untitled,
          ...(href && { content: { type: 'link', url: href } }),
        });
        // O link não tem o que editar de cara: mostra o tópico onde entrou.
        path = kind === 'link' ? `/topics/${target}` : itemPath(item);
      }
      await qc.invalidateQueries();
      onDone();
      navigate(path);
    } catch {
      setError(t.notes.actionError);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="flex w-full flex-col gap-3">
      {kind === 'link' && (
        <label className="flex flex-col gap-1">
          <span className="text-sm text-gray">{t.links.url}</span>
          <input
            autoFocus
            inputMode="url"
            autoCapitalize="off"
            spellCheck={false}
            required
            maxLength={2048}
            placeholder="https://"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className={inputClass}
          />
        </label>
      )}
      <label className="flex flex-col gap-1">
        <span className="text-sm text-gray">{isTopic ? t.tree.topicName : t.quick.title}</span>
        <input
          autoFocus={kind !== 'link'}
          required={isTopic}
          maxLength={255}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={inputClass}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-sm text-gray">{isTopic ? t.quick.parent : t.quick.topic}</span>
        <select value={target} onChange={(e) => setChosen(e.target.value)} className={inputClass}>
          {isTopic && <option value="">{t.quick.root}</option>}
          {topics.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      {noTopics && <p className="text-yellow">{t.quick.noTopics}</p>}
      {error && (
        <p role="alert" className="text-yellow">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy || (!isTopic && !target)}>
          {t.quick.create}
        </Button>
        <Button type="button" variant="ghost" onClick={onBack}>
          {t.quick.back}
        </Button>
      </div>
    </form>
  );
}

function Dialog({ currentTopic, onClose }: { currentTopic: string | null; onClose: () => void }) {
  const [kind, setKind] = useState<Kind | null>(null);
  const panel = useRef<HTMLDivElement>(null);

  // Lido na primeira renderização: depois o autoFocus da roda já tomou o foco.
  const [opener] = useState(() => document.activeElement as HTMLElement | null);
  useEffect(() => () => opener?.focus?.(), [opener]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (!kind && /^[1-5]$/.test(e.key)) {
      e.preventDefault();
      setKind(KINDS[Number(e.key) - 1]!.kind);
    } else if (e.key === 'Tab') {
      // Mantém o foco dentro do modal.
      const focusable = [
        ...panel.current!.querySelectorAll<HTMLElement>('button:enabled, input, select'),
      ];
      const edge = e.shiftKey ? focusable[0] : focusable.at(-1);
      if (document.activeElement === edge) {
        e.preventDefault();
        (e.shiftKey ? focusable.at(-1) : focusable[0])?.focus();
      }
    }
  };

  return createPortal(
    <div
      className="confirm-backdrop fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={kind ? t.quick.newKind(t.quick.kinds[kind]) : t.quick.open}
        onKeyDown={onKeyDown}
        className="confirm-panel poster-panel flex max-h-full w-full max-w-sm flex-col items-center gap-3 overflow-y-auto rounded-panel border-2 border-terracotta p-4"
      >
        <h2 className="font-topic text-3xl tracking-wide uppercase">
          {kind ? t.quick.newKind(t.quick.kinds[kind]) : t.quick.open}
        </h2>
        {kind ? (
          <CreateForm
            kind={kind}
            currentTopic={currentTopic}
            onBack={() => setKind(null)}
            onDone={onClose}
          />
        ) : (
          <>
            <Wheel onPick={setKind} />
            <Button variant="ghost" onClick={onClose}>
              {t.cancel}
            </Button>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** Botão flutuante e atalho "N" para criar de qualquer tela. */
export function QuickCreate() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const currentTopic = /^\/topics\/([^/]+)/.exec(pathname)?.[1] ?? null;
  // Na revisão o botão atrapalharia as respostas.
  const hidden = pathname === '/review';

  useEffect(() => {
    if (hidden) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'n' || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const el = e.target as HTMLElement;
      // Digitando, ou com outro modal aberto, "n" é só a letra.
      if (el.isContentEditable || el.closest('input, textarea, select, [contenteditable="true"]'))
        return;
      if (document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault();
      setOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hidden]);

  if (hidden) return null;

  return (
    <>
      <button
        type="button"
        aria-label={t.quick.open}
        aria-keyshortcuts="n"
        title={`${t.quick.open} (N)`}
        onClick={() => setOpen(true)}
        className="fixed right-4 bottom-16 z-20 size-14 rounded-full bg-red text-3xl text-white shadow-lg hover:bg-terracotta md:bottom-6"
      >
        <Icon name="plus" />
      </button>
      {open && <Dialog currentTopic={currentTopic} onClose={() => setOpen(false)} />}
    </>
  );
}
