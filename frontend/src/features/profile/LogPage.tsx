import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../lib/strings';
import { useSummary } from '../decks/useDecks';
import { getHistory, getProgress, listGoals } from './api';
import { entryText } from './labels';

type Tab = 'tasks' | 'today' | 'history';
const TABS: Tab[] = ['tasks', 'today', 'history'];
const goalText = t.profile.goals;

/** AAAA-MM-DD é um dia, não um instante: formatar em UTC evita voltar um dia. */
const formatDay = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('pt-BR', { timeZone: 'UTC' });

function Status({ pending, error }: { pending: boolean; error: boolean }) {
  if (error)
    return (
      <p role="alert" className="text-yellow">
        {t.auth.generic}
      </p>
    );
  return pending ? <p className="text-gray">{t.loading}</p> : null;
}

function Tasks() {
  const goals = useQuery({ queryKey: ['goals'], queryFn: listGoals, staleTime: 0 });
  return (
    <>
      <Status pending={goals.isPending} error={goals.isError} />
      {goals.data?.length === 0 && <p className="font-text text-gray">{t.log.noTasks}</p>}
      <ul className="flex flex-col gap-3">
        {goals.data?.map((g) => (
          <li key={g.id} className="flex flex-col gap-1 bg-card p-4">
            <p className="font-sub text-lg font-semibold break-words">{g.title}</p>
            <p className="text-sm text-gray">
              {goalText.periods[g.period]} ·{' '}
              {g.medal ? goalText.medals[g.medal] : goalText.none}
            </p>
            {g.objectives.map((o) => (
              <p key={o.metric} className="flex justify-between gap-2 text-sm">
                <span>{goalText.metrics[o.metric]}</span>
                <span>
                  {Math.min(o.current, o.target)}/{o.target}
                </span>
              </p>
            ))}
          </li>
        ))}
      </ul>
    </>
  );
}

function Check({ done, children }: { done: boolean; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3 py-3">
      <span
        role="img"
        aria-label={done ? t.log.done : t.log.pending}
        className="flex size-6 shrink-0 items-center justify-center border-2 border-gray text-yellow"
      >
        {done && '✓'}
      </span>
      <span className="min-w-0 break-words">{children}</span>
    </li>
  );
}

function Today() {
  const summary = useSummary();
  const progress = useQuery({ queryKey: ['progress'], queryFn: getProgress, staleTime: 0 });
  const goals = useQuery({ queryKey: ['goals'], queryFn: listGoals, staleTime: 0 });
  const queries = [summary, progress, goals];
  const due = summary.data?.total;
  const p = progress.data;

  return (
    <>
      <Status
        pending={queries.some((q) => q.isPending)}
        error={queries.some((q) => q.isError)}
      />
      {due !== undefined && p && goals.data && (
        <ul className="divide-y divide-gray/30 border-y border-gray/30">
          <Check done={due === 0}>
            {due ? (
              <Link to="/review" className="underline">
                {t.log.dueCards(due)}
              </Link>
            ) : (
              t.log.dueCards(0)
            )}
          </Check>
          {goals.data
            .filter((g) => g.period === 'day')
            .flatMap((g) =>
              g.objectives.map((o) => (
                <Check key={`${g.id}-${o.metric}`} done={o.current >= o.target}>
                  {t.log.goalObjective(
                    g.title,
                    goalText.metrics[o.metric],
                    Math.min(o.current, o.target),
                    o.target,
                  )}
                </Check>
              )),
            )}
          {/* O teto diário é limite, não obrigação: o item marca quando há estudo no dia. */}
          <Check done={p.todayXp > 0}>{t.log.dailyXp(p.todayXp, p.dailyCap)}</Check>
        </ul>
      )}
    </>
  );
}

function History() {
  const history = useQuery({ queryKey: ['history'], queryFn: getHistory, staleTime: 0 });
  const entries = history.data?.history;
  return (
    <>
      <Status pending={history.isPending} error={history.isError} />
      {entries?.length === 0 && <p className="font-text text-gray">{t.log.noHistory}</p>}
      <ul className="divide-y divide-gray/30">
        {entries?.map((e) => (
          <li key={e.key} className="flex justify-between gap-3 py-3">
            <span className="min-w-0 break-words">{entryText(e)}</span>
            <time dateTime={e.date} className="shrink-0 text-sm text-gray">
              {formatDay(e.date)}
            </time>
          </li>
        ))}
      </ul>
    </>
  );
}

export function LogPage() {
  const [tab, setTab] = useState<Tab>('tasks');
  return (
    <section className="flex flex-col gap-4">
      <Link to="/profile" className="self-start text-gray underline">
        {t.profile.achievements.back}
      </Link>
      <h1 className="font-topic text-4xl tracking-wide text-red uppercase">{t.log.title}</h1>
      <div role="tablist" aria-label={t.log.title} className="flex border-b border-gray/30">
        {TABS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`min-h-11 flex-1 border-b-2 font-sub font-semibold ${
              tab === id ? 'border-red text-white' : 'border-transparent text-gray'
            }`}
          >
            {t.log.tabs[id]}
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-label={t.log.tabs[tab]} className="flex flex-col gap-3">
        {tab === 'tasks' && <Tasks />}
        {tab === 'today' && <Today />}
        {tab === 'history' && <History />}
      </div>
    </section>
  );
}
