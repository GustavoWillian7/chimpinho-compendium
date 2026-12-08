import { useQueries } from '@tanstack/react-query';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Icon } from '../../components/Icon';
import { t } from '../../lib/strings';
import { getNote, type Note } from '../notes/api';
import { useNotes } from '../notes/useNotes';
import { findNode } from '../tree/api';
import { useTree } from '../tree/useTree';
import { hasText, NoteContent } from './NoteContent';
import { entryAt, pageAt, pageCount, pageWidth, viewStart, visibleRange } from './pages';

/** Espaço entre páginas (px); na vista dupla é onde fica a lombada. */
const GAP = 64;
const SPREAD_QUERY = '(min-width: 1024px)';
const SWIPE_PX = 50;

const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });

function useSpread() {
  const [spread, setSpread] = useState(() => window.matchMedia?.(SPREAD_QUERY).matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.(SPREAD_QUERY);
    if (!mq) return;
    const onChange = () => setSpread(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return spread;
}

function Book({ notes, startNote }: { notes: Note[]; startNote: string | null }) {
  const perView = useSpread() ? 2 : 1;
  const columns = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const [layout, setLayout] = useState({ total: 1, step: 0, starts: [] as number[] });
  // Abre na nota pedida só na primeira medição; depois mantém a página.
  const opened = useRef(false);
  const touchX = useRef<number | null>(null);

  const measure = useCallback(() => {
    const el = columns.current;
    if (!el) return;
    const width = pageWidth(el.clientWidth, perView, GAP);
    const total = pageCount(el.scrollWidth, width, GAP);
    const starts = notes.map((n) => {
      const entry = el.querySelector<HTMLElement>(`[data-entry="${n.id}"]`);
      return entry ? pageAt(entry.offsetLeft, width, GAP) : 0;
    });
    setLayout({ total, step: width + GAP, starts });
    setPage((p) => {
      if (!opened.current) {
        opened.current = true;
        const i = notes.findIndex((n) => n.id === startNote);
        if (i >= 0) return viewStart(starts[i] ?? 0, perView, total);
      }
      return viewStart(p, perView, total);
    });
  }, [notes, perView, startNote]);

  useLayoutEffect(() => {
    measure();
    const el = columns.current;
    // A fonte manuscrita muda a altura das linhas: mede de novo quando carrega.
    void document.fonts?.ready.then(measure);
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure]);

  const start = viewStart(page, perView, layout.total);
  const canPrev = start > 0;
  const canNext = start + perView < layout.total;
  const prev = useCallback(
    () => setPage((p) => Math.max(0, viewStart(p, perView, layout.total) - perView)),
    [perView, layout.total],
  );
  const next = useCallback(
    () =>
      setPage((p) =>
        viewStart(viewStart(p, perView, layout.total) + perView, perView, layout.total),
      ),
    [perView, layout.total],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowLeft') prev();
      else if (e.key === 'ArrowRight') next();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [prev, next]);

  const range = visibleRange(start, perView, layout.total);
  // Aberto a partir de uma nota: "Editar" volta para ela enquanto ela estiver à vista.
  const opener = notes.findIndex((n) => n.id === startNote);
  const openerStart = layout.starts[opener];
  const openerVisible =
    openerStart !== undefined && openerStart >= start && openerStart < start + perView;
  const current = notes[openerVisible ? opener : entryAt(layout.starts, start)] ?? notes[0]!;

  return (
    <div className="flex flex-col gap-3">
      <div
        className={`diary-book ${perView === 2 ? 'is-spread' : ''}`}
        onTouchStart={(e) => (touchX.current = e.touches[0]?.clientX ?? null)}
        onTouchEnd={(e) => {
          const from = touchX.current;
          const to = e.changedTouches[0]?.clientX;
          touchX.current = null;
          if (from == null || to == null || Math.abs(to - from) < SWIPE_PX) return;
          if (to < from) next();
          else prev();
        }}
      >
        <div className="diary-clip">
          <div
            ref={columns}
            className="diary-columns"
            style={{
              columnCount: perView,
              columnGap: GAP,
              transform: `translateX(${-start * layout.step}px)`,
            }}
          >
            {notes.map((n) => (
              <article key={n.id} data-entry={n.id} className="diary-entry">
                <header>
                  <h2>{n.title.trim() || t.notes.untitled}</h2>
                  <p className="diary-date">{longDate(n.createdAt)}</p>
                </header>
                {hasText(n.content) && <NoteContent content={n.content} links={n.links} />}
              </article>
            ))}
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={prev}
          disabled={!canPrev}
          aria-label={t.diary.prev}
          className="min-h-11 min-w-11 text-2xl text-gray hover:text-yellow disabled:opacity-30"
        >
          ‹
        </button>
        <p aria-live="polite" className="font-sub text-gray">
          {t.diary.pages(range.from, range.to, layout.total)}
        </p>
        <button
          type="button"
          onClick={next}
          disabled={!canNext}
          aria-label={t.diary.next}
          className="min-h-11 min-w-11 text-2xl text-gray hover:text-yellow disabled:opacity-30"
        >
          ›
        </button>
      </div>
      <div className="flex justify-end">
        <Link
          to={`/notes/${current.id}`}
          className="flex min-h-11 items-center gap-2 rounded-panel px-4 font-sub font-semibold tracking-wide [font-variant-caps:small-caps] hover:bg-row hover:text-yellow"
        >
          <Icon name="edit" />
          {t.diary.edit(current.title.trim() || t.notes.untitled)}
        </Link>
      </div>
    </div>
  );
}

export function DiaryPage() {
  const { nodeId = '' } = useParams();
  const [params] = useSearchParams();
  const tree = useTree();
  const list = useNotes(nodeId);
  const ids = (list.data ?? []).filter((n) => n.type === 'note').map((n) => n.id);
  const notes = useQueries({
    queries: ids.map((id) => ({ queryKey: ['item', id], queryFn: () => getNote(id), gcTime: 0 })),
  });
  const node = tree.data ? findNode(tree.data, nodeId) : undefined;

  const loading = list.isPending || notes.some((q) => q.isPending);
  const failed = list.isError || notes.some((q) => q.isError);
  const loaded = notes.flatMap((q) => (q.data ? [q.data] : []));

  return (
    <section className="flex flex-col gap-4">
      <Link to={`/topics/${nodeId}`} className="min-h-11 py-2 text-gray hover:text-yellow">
        ← {t.notes.back}
      </Link>
      <h1 className="border-b-2 border-gray/60 pb-3 font-topic text-4xl tracking-wide break-words uppercase">
        {node?.title ?? t.diary.title}
      </h1>
      {failed ? (
        <p role="alert" className="text-yellow">
          {t.diary.error}
        </p>
      ) : loading ? (
        <p className="text-gray">{t.loading}</p>
      ) : loaded.length === 0 ? (
        <p className="font-text text-gray">{t.diary.empty}</p>
      ) : (
        <Book notes={loaded} startNote={params.get('note')} />
      )}
    </section>
  );
}
