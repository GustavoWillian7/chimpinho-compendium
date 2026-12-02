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

// Geometria da roda num quadro de 100x100 (centro em 50,50).
const OUTER = 49;
const INNER = 31;
const SLICE = 360 / KINDS.length;
const GAP = 4;

/** Ponto a `deg` graus (0 = topo, sentido horário). */
const point = (radius: number, deg: number): [number, number] => {
  const rad = ((deg - 90) * Math.PI) / 180;
  return [50 + radius * Math.cos(rad), 50 + radius * Math.sin(rad)];
};

const sliceShape = (i: number) => {
  const from = i * SLICE - SLICE / 2 + GAP / 2;
  const to = from + SLICE - GAP;
  const [a, b, c, d] = [
    point(OUTER, from),
    point(OUTER, to),
    point(INNER, to),
    point(INNER, from),
  ];
  // O recorte do botão segue o arco por pontos, para o clique valer só na fatia.
  const steps = Array.from({ length: 9 }, (_, k) => from + ((to - from) * k) / 8);
  const clip = [
    ...steps.map((deg) => point(OUTER + 1, deg)),
    ...[...steps].reverse().map((deg) => point(INNER, deg)),
  ];
  const [e, f] = [point(OUTER - 0.9, from), point(OUTER - 0.9, to)];
  return {
    fill: `M${a}A${OUTER} ${OUTER} 0 0 1 ${b}L${c}A${INNER} ${INNER} 0 0 0 ${d}Z`,
    arc: `M${e}A${OUTER - 0.9} ${OUTER - 0.9} 0 0 1 ${f}`,
    clip: `polygon(${clip.map(([x, y]) => `${x}% ${y}%`).join(',')})`,
    label: point((OUTER + INNER) / 2, i * SLICE),
  };
};

/** As cinco opções em anel fatiado; as teclas 1 a 5 escolhem direto. */
function Wheel({ onPick }: { onPick: (kind: Kind) => void }) {
  const [active, setActive] = useState<Kind>(KINDS[0]!.kind);
  return (
    <div className="relative aspect-square w-[min(92vw,68dvh,42rem)]">
      <ul>
        {KINDS.map(({ kind, icon }, i) => {
          const shape = sliceShape(i);
          return (
            <li key={kind}>
              <button
                type="button"
                autoFocus={i === 0}
                onClick={() => onPick(kind)}
                onFocus={() => setActive(kind)}
                onMouseEnter={(e) => e.currentTarget.focus()}
                className="group absolute inset-0 cursor-pointer font-sub text-sm font-semibold text-gray focus-visible:text-white focus-visible:outline-none sm:text-lg"
                style={{ clipPath: shape.clip }}
              >
                <svg aria-hidden viewBox="0 0 100 100" className="absolute inset-0 size-full">
                  <path
                    d={shape.fill}
                    filter="url(#ink-edge)"
                    className="fill-card group-focus:fill-row"
                  />
                  <path
                    d={shape.arc}
                    fill="none"
                    strokeWidth="1.8"
                    className="stroke-transparent group-focus:stroke-red"
                  />
                </svg>
                <span
                  className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1"
                  style={{ left: `${shape.label[0]}%`, top: `${shape.label[1]}%` }}
                >
                  <span className="text-2xl text-white sm:text-4xl">
                    <Icon name={icon} />
                  </span>
                  {t.quick.kinds[kind]}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-[21%] flex flex-col items-center justify-center gap-2 rounded-full border border-white/10 bg-white/10 p-3 text-center sm:p-6"
      >
        <p className="font-sub text-lg font-bold [font-variant-caps:small-caps] sm:text-2xl">
          {t.quick.kinds[active]}
        </p>
        <p className="font-text text-sm text-white/80 sm:text-base">{t.quick.hints[active]}</p>
      </div>
    </div>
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
  useEffect(() => {
    // O modo estrito roda a limpeza logo na abertura e levaria o foco de volta a quem abriu.
    if (!panel.current?.contains(document.activeElement))
      panel.current?.querySelector('button')?.focus();
    return () => opener?.focus?.();
  }, [opener]);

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
      className="confirm-backdrop fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm backdrop-grayscale"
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
        className={`confirm-panel flex max-h-full flex-col items-center gap-3 overflow-y-auto p-4 ${
          kind ? 'poster-panel w-full max-w-sm rounded-panel border-2 border-terracotta' : ''
        }`}
      >
        <h2
          className={`font-topic tracking-wide uppercase ${kind ? 'text-3xl' : 'ink-panel px-10 py-2 text-2xl'}`}
        >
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
