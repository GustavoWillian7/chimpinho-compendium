import { Icon } from '../../components/Icon';
import { t } from '../../lib/strings';
import type { NoteSummary } from './api';

/** Quadro de resumo do tópico: progresso das checklists e contagem por tipo. */
export function TopicSummary({ notes }: { notes: NoteSummary[] }) {
  let done = 0;
  let total = 0;
  for (const n of notes) {
    done += n.progress?.done ?? 0;
    total += n.progress?.total ?? 0;
  }
  // Sem itens de checklist não há o que medir: a barra não aparece.
  const percent = total > 0 ? Math.round((done / total) * 100) : null;
  const known = ['flashcard_deck', 'checklist', 'link'];
  const rows = [
    { label: t.summary.notes, count: notes.filter((n) => !known.includes(n.type)).length },
    { label: t.summary.decks, count: notes.filter((n) => n.type === 'flashcard_deck').length },
    { label: t.summary.checklists, count: notes.filter((n) => n.type === 'checklist').length },
    { label: t.summary.links, count: notes.filter((n) => n.type === 'link').length },
  ];

  return (
    <aside aria-label={t.summary.title} className="flex flex-col gap-4">
      <div className="ink-panel flex h-40 items-center justify-center text-7xl [--ink:var(--color-card)] max-lg:hidden">
        <Icon name="cards" />
      </div>
      {percent !== null && (
        <div
          role="progressbar"
          aria-label={t.summary.progress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="h-1.5 bg-meter-empty"
        >
          <div className="h-full bg-meter" style={{ width: `${percent}%` }} />
        </div>
      )}
      <dl className="grid grid-cols-[1fr_auto] gap-y-2 font-text text-lg">
        {percent !== null && (
          <>
            <dt>{t.summary.progress}</dt>
            <dd className="text-right">{percent}%</dd>
          </>
        )}
        {rows.map((r) => (
          <div key={r.label} className={`contents ${r.count === 0 ? 'text-gray/70' : ''}`}>
            <dt>{r.label}</dt>
            <dd className="text-right">{r.count}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}
