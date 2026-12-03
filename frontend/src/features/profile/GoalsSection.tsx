import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Button } from '../../components/Button';
import { useConfirm } from '../../components/ConfirmDialog';
import { Field } from '../../components/Field';
import { t } from '../../lib/strings';
import { createGoal, deleteGoal, listGoals, type Metric, type NewGoal, type Period } from './api';

const s = t.profile.goals;
const METRICS: Metric[] = ['cards', 'checklists', 'xp'];
const PERIODS: Period[] = ['day', 'week', 'month'];
const MEDAL_COLOR = { bronze: 'text-terracotta', silver: 'text-gray', gold: 'text-yellow' };

function GoalForm({ busy, onSubmit }: { busy: boolean; onSubmit: (goal: NewGoal) => void }) {
  const [title, setTitle] = useState('');
  const [period, setPeriod] = useState<Period>('day');
  const [targets, setTargets] = useState<Record<Metric, string>>({ cards: '', checklists: '', xp: '' });
  const objectives = METRICS.filter((m) => targets[m]).map((m) => ({
    metric: m,
    target: Number(targets[m]),
  }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit({ title: title.trim(), period, objectives });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 bg-card p-4">
      <Field label={s.name} value={title} maxLength={100} required onChange={(e) => setTitle(e.target.value)} />
      <label className="flex flex-col gap-1 text-sm text-gray">
        {s.period}
        <select
          value={period}
          onChange={(e) => setPeriod(e.target.value as Period)}
          className="min-h-11 rounded-panel border border-gray/40 bg-black px-3 text-base text-white focus:border-yellow"
        >
          {PERIODS.map((p) => (
            <option key={p} value={p}>
              {s.periods[p]}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-sub font-semibold">{s.objectives}</legend>
        {METRICS.map((m) => (
          <Field
            key={m}
            label={s.metrics[m]}
            type="number"
            inputMode="numeric"
            min={1}
            max={100000}
            step={1}
            value={targets[m]}
            onChange={(e) => setTargets({ ...targets, [m]: e.target.value })}
          />
        ))}
      </fieldset>
      <Button type="submit" className="self-start" disabled={busy || !title.trim() || !objectives.length}>
        {s.create}
      </Button>
    </form>
  );
}

export function GoalsSection() {
  const qc = useQueryClient();
  const goals = useQuery({ queryKey: ['goals'], queryFn: listGoals, staleTime: 0 });
  const [adding, setAdding] = useState(false);
  const { confirm, dialog } = useConfirm();
  const refresh = () => qc.invalidateQueries({ queryKey: ['goals'] });
  const create = useMutation({
    mutationFn: createGoal,
    onSuccess: () => setAdding(false),
    onSettled: refresh,
  });
  const remove = useMutation({ mutationFn: deleteGoal, onSettled: refresh });

  return (
    <div className="flex flex-col gap-3">
      {dialog}
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-menu text-2xl tracking-wide uppercase">{s.title}</h2>
        <Button variant="ghost" aria-expanded={adding} onClick={() => setAdding(!adding)}>
          {adding ? t.cancel : s.add}
        </Button>
      </div>
      {adding && <GoalForm busy={create.isPending} onSubmit={create.mutate} />}
      {(goals.isError || create.isError || remove.isError) && (
        <p role="alert" className="text-yellow">
          {t.auth.generic}
        </p>
      )}
      {goals.data?.length === 0 && <p className="font-text text-gray">{s.empty}</p>}
      <ul className="flex flex-col gap-3">
        {goals.data?.map((g) => (
          <li key={g.id} className="flex flex-col gap-2 bg-card p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-sub text-lg font-semibold break-words">{g.title}</p>
                <p className="text-sm text-gray">
                  {s.periods[g.period]} ·{' '}
                  <span className={g.medal ? MEDAL_COLOR[g.medal] : ''}>
                    {g.medal ? `● ${s.medals[g.medal]}` : s.none}
                  </span>
                </p>
              </div>
              <Button
                variant="ghost"
                disabled={remove.isPending}
                aria-label={`${s.remove}: ${g.title}`}
                onClick={async () => {
                  if (await confirm(s.confirmRemove(g.title))) remove.mutate(g.id);
                }}
              >
                {s.remove}
              </Button>
            </div>
            {g.objectives.map((o) => (
              <div key={o.metric} className="flex flex-col gap-1">
                <p className="flex justify-between gap-2 text-sm">
                  <span>{s.metrics[o.metric]}</span>
                  <span>
                    {Math.min(o.current, o.target)}/{o.target}
                  </span>
                </p>
                <div aria-hidden className="h-2 bg-meter-empty">
                  <div
                    className="h-full bg-meter"
                    style={{ width: `${Math.min(100, (o.current / o.target) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
}
