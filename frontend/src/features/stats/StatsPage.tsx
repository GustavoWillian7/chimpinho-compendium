import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { t } from '../../lib/strings';
import { getStats, PERIODS, type DayStats, type Stats, type StatsPeriod } from './api';
import { BarChart, ChartPanel, HBars, Heatmap, shortDate, type Bar } from './charts';

export const statsKey = (days: StatsPeriod, deckId: string | null) => ['stats', days, deckId] as const;

/** "1 h 05 min", "12 min", "45 s". */
export function formatDuration(ms: number) {
  const totalMin = Math.floor(ms / 60_000);
  if (totalMin === 0) return `${Math.round(ms / 1000)} s`;
  const h = Math.floor(totalMin / 60);
  const min = totalMin % 60;
  return h === 0 ? `${min} min` : `${h} h ${String(min).padStart(2, '0')} min`;
}

const accuracyOf = (reviews: number, correct: number) => (reviews === 0 ? null : correct / reviews);

/**
 * Um ano em barras diárias ficaria ilegível: agrupa em blocos de 7 dias contados a partir
 * de hoje, para a última barra (a atual) ser uma semana inteira; a primeira pode ser parcial.
 */
function reviewBars(perDay: DayStats[]): Bar[] {
  if (perDay.length <= 31) {
    return perDay.map((d) => ({
      key: d.date,
      value: d.reviews,
      label: shortDate(d.date),
      name: shortDate(d.date),
      tip: t.stats.dayTip(shortDate(d.date), d.reviews, accuracyOf(d.reviews, d.correct)),
    }));
  }
  const bars: Bar[] = [];
  for (let end = perDay.length; end > 0; end -= 7) {
    const week = perDay.slice(Math.max(0, end - 7), end);
    const reviews = week.reduce((s, d) => s + d.reviews, 0);
    const correct = week.reduce((s, d) => s + d.correct, 0);
    const name = t.stats.weekOf(shortDate(week[0]!.date));
    bars.push({
      key: week[0]!.date,
      value: reviews,
      label: shortDate(week[0]!.date),
      name,
      tip: t.stats.dayTip(name, reviews, accuracyOf(reviews, correct)),
    });
  }
  return bars.reverse();
}

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="ink-panel flex flex-col gap-1 p-4">
      <span className="text-sm text-gray">{label}</span>
      <span className="font-sub text-3xl font-semibold">{value}</span>
      {note && <span className="text-sm text-gray">{note}</span>}
    </div>
  );
}

function Filters({
  days,
  deckId,
  decks,
  onChange,
}: {
  days: StatsPeriod;
  deckId: string | null;
  decks: Stats['decks'];
  onChange: (days: StatsPeriod, deckId: string | null) => void;
}) {
  return (
    <div role="group" aria-label={t.stats.filters} className="flex flex-wrap items-end gap-3">
      <div role="radiogroup" aria-label={t.stats.period} className="flex rounded-panel border border-gray/40">
        {PERIODS.map((p) => (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={p === days}
            onClick={() => onChange(p, deckId)}
            className={`min-h-11 px-3 font-sub font-semibold ${
              p === days ? 'bg-red text-white' : 'text-gray hover:text-white'
            }`}
          >
            {t.stats.periods[p]}
          </button>
        ))}
      </div>
      <label className="flex flex-col gap-1">
        <span className="text-sm text-gray">{t.stats.deck}</span>
        <select
          value={deckId ?? ''}
          onChange={(e) => onChange(days, e.target.value || null)}
          className="min-h-11 rounded-panel border border-gray/40 bg-black px-2"
        >
          <option value="">{t.stats.allDecks}</option>
          {decks.map((d) => (
            <option key={d.id} value={d.id}>
              {d.title}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export function StatsPage() {
  const [params, setParams] = useSearchParams();
  const asked = Number(params.get('days'));
  const days: StatsPeriod = (PERIODS as readonly number[]).includes(asked) ? (asked as StatsPeriod) : 30;
  const deckId = params.get('deck');

  const query = useQuery({
    queryKey: statsKey(days, deckId),
    queryFn: () => getStats(days, deckId),
    placeholderData: keepPreviousData,
  });

  // Filtros na URL: voltar e compartilhar mantêm a escolha.
  const onChange = (nextDays: StatsPeriod, nextDeck: string | null) => {
    const next = new URLSearchParams();
    if (nextDays !== 30) next.set('days', String(nextDays));
    if (nextDeck) next.set('deck', nextDeck);
    setParams(next, { replace: true });
  };

  const s = query.data;

  return (
    <section className="flex flex-col gap-5">
      <Link to="/progress" className="self-start text-gray underline">
        {t.hub.back}
      </Link>
      <h1 className="font-topic text-4xl tracking-wide text-red uppercase">{t.stats.title}</h1>
      {query.isPending && <p className="text-gray">{t.loading}</p>}
      {query.isError && !s && (
        <p role="alert" className="text-yellow">
          {t.stats.error}
        </p>
      )}
      {s && (
        <>
          <Filters days={days} deckId={deckId} decks={s.decks} onChange={onChange} />

          <h2 className="font-menu text-2xl tracking-wide uppercase">{t.stats.study}</h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile
              label={t.stats.reviews}
              value={String(s.summary.reviews)}
              note={t.stats.studiedDays(s.summary.studiedDays, s.period.days)}
            />
            <Tile
              label={t.stats.accuracy}
              value={s.summary.accuracy === null ? '–' : `${Math.round(s.summary.accuracy * 100)}%`}
              note={t.stats.accuracyHint}
            />
            <Tile label={t.stats.time} value={formatDuration(s.summary.timeMs)} />
            <Tile
              label={t.stats.streak}
              value={t.stats.streakValue(s.streak.current)}
              note={t.stats.best(s.streak.best)}
            />
          </div>
          {!deckId && s.summary.checklists > 0 && (
            <p className="text-gray">{t.stats.checklists(s.summary.checklists)}</p>
          )}

          <ChartPanel title={s.period.days > 31 ? t.stats.perWeek : t.stats.perDay}>
            <BarChart
              bars={reviewBars(s.perDay)}
              idle={s.summary.reviews === 0 ? t.stats.empty : t.stats.studiedDays(s.summary.studiedDays, s.period.days)}
            />
          </ChartPanel>

          <ChartPanel title={t.stats.forecast} hint={t.stats.forecastHint}>
            <BarChart
              highlight="first"
              bars={s.forecast.map((f) => ({
                key: f.date,
                value: f.due,
                label: shortDate(f.date),
                name: shortDate(f.date),
                tip: t.stats.dueTip(shortDate(f.date), f.due),
              }))}
              idle={t.stats.dueTip(t.stats.today, s.forecast[0]?.due ?? 0)}
            />
          </ChartPanel>

          <ChartPanel title={t.stats.calendar}>
            <Heatmap days={s.calendar} />
          </ChartPanel>

          <ChartPanel title={t.stats.cards} hint={t.stats.stagesHint}>
            <HBars
              rows={(['new', 'learning', 'young', 'mature'] as const).map((k) => ({
                key: k,
                label: t.stats.stages[k],
                value: s.cards[k],
              }))}
            />
          </ChartPanel>

          <h2 className="font-menu text-2xl tracking-wide uppercase">{t.stats.collection}</h2>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {(['notes', 'decks', 'checklists', 'links', 'tags'] as const).map((k) => (
              <div key={k} className="ink-panel flex flex-col-reverse gap-1 p-4">
                <dt className="text-sm text-gray">{t.stats.collectionItems[k]}</dt>
                <dd className="font-sub text-3xl font-semibold">{s.collection[k]}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </section>
  );
}
