import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/Button';
import { useConfirm } from '../../components/ConfirmDialog';
import { Field } from '../../components/Field';
import { t } from '../../lib/strings';
import {
  createAchievement,
  deleteAchievement,
  listAchievements,
  type Achievement,
  type Metric,
  type NewAchievement,
} from './api';
import { Badge } from './Badge';

const s = t.profile.achievements;
const METRICS: Metric[] = ['cards', 'checklists', 'xp'];
const ROMAN = ['I', 'II', 'III', 'IV'];

const nameOf = (a: Achievement) => a.title ?? `${s.names[a.metric]} ${ROMAN[(a.tier ?? 1) - 1]}`;
const percent = (a: Achievement) => Math.min(100, (a.current / a.target) * 100);

function AchievementForm({
  busy,
  onSubmit,
}: {
  busy: boolean;
  onSubmit: (a: NewAchievement) => void;
}) {
  const [title, setTitle] = useState('');
  const [metric, setMetric] = useState<Metric>('cards');
  const [target, setTarget] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit({ title: title.trim(), metric, target: Number(target) });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 bg-card p-4">
      <Field label={s.name} value={title} maxLength={100} required onChange={(e) => setTitle(e.target.value)} />
      <label className="flex flex-col gap-1 text-sm text-gray">
        {s.metric}
        <select
          value={metric}
          onChange={(e) => setMetric(e.target.value as Metric)}
          className="min-h-11 rounded-panel border border-gray/40 bg-black px-3 text-base text-white focus:border-yellow"
        >
          {METRICS.map((m) => (
            <option key={m} value={m}>
              {s.metrics[m]}
            </option>
          ))}
        </select>
      </label>
      <Field
        label={s.target}
        type="number"
        inputMode="numeric"
        min={1}
        max={100000}
        step={1}
        required
        value={target}
        onChange={(e) => setTarget(e.target.value)}
      />
      <Button type="submit" className="self-start" disabled={busy || !title.trim() || !target}>
        {s.create}
      </Button>
    </form>
  );
}

function Grid({
  list,
  selected,
  onSelect,
}: {
  list: Achievement[];
  selected?: string;
  onSelect: (id: string) => void;
}) {
  return (
    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {list.map((a) => (
        <li key={a.id}>
          <button
            type="button"
            aria-label={`${nameOf(a)}: ${a.unlocked ? s.unlocked : s.locked}`}
            aria-pressed={a.id === selected}
            onClick={() => onSelect(a.id)}
            className={`flex w-full flex-col gap-2 border-2 bg-card ${
              a.id === selected ? 'border-red' : 'border-transparent'
            }`}
          >
            <span className={`mx-auto mt-2 size-16 ${a.unlocked ? 'text-white' : 'text-gray/40'}`}>
              <Badge metric={a.title ? 'custom' : a.metric} tier={a.tier} />
            </span>
            <span className="block h-1 w-full bg-meter-empty">
              <span className="block h-full bg-meter" style={{ width: `${percent(a)}%` }} />
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function AchievementsPage() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['achievements'], queryFn: listAchievements, staleTime: 0 });
  const [selectedId, setSelected] = useState<string>();
  const [adding, setAdding] = useState(false);
  const { confirm, dialog } = useConfirm();
  const refresh = () => qc.invalidateQueries({ queryKey: ['achievements'] });
  const create = useMutation({
    mutationFn: createAchievement,
    onSuccess: () => setAdding(false),
    onSettled: refresh,
  });
  const remove = useMutation({ mutationFn: deleteAchievement, onSettled: refresh });

  const data = query.data;
  const all = data ? [...data.builtin, ...data.custom] : [];
  const selected = all.find((a) => a.id === selectedId) ?? all[0];

  return (
    <section className="flex flex-col gap-4">
      {dialog}
      <Link to="/profile" className="self-start text-gray underline">
        {s.back}
      </Link>
      <h1 className="font-topic text-4xl tracking-wide text-red uppercase">{s.title}</h1>
      {query.isPending && <p className="text-gray">{t.loading}</p>}
      {(query.isError || create.isError || remove.isError) && (
        <p role="alert" className="text-yellow">
          {t.auth.generic}
        </p>
      )}
      {data && selected && (
        <>
          <p className="font-sub text-lg text-gray">
            {s.count(all.filter((a) => a.unlocked).length, all.length)}
          </p>
          <div className="flex flex-col gap-4 md:flex-row md:items-start">
            {/* No celular o detalhe acompanha a rolagem: o toque na grade fica visível. */}
            <div
              aria-live="polite"
              className="sticky top-0 z-10 flex items-center gap-4 bg-card p-4 md:w-72 md:shrink-0 md:flex-col md:text-center"
            >
              <span
                className={`size-20 shrink-0 md:size-32 ${selected.unlocked ? 'text-white' : 'text-gray/40'}`}
              >
                <Badge metric={selected.title ? 'custom' : selected.metric} tier={selected.tier} />
              </span>
              <div className="flex min-w-0 flex-col gap-1">
                <p className="font-sub text-lg font-semibold break-words">{nameOf(selected)}</p>
                <p className="text-sm">
                  {s.metrics[selected.metric]}: {Math.min(selected.current, selected.target)}/
                  {selected.target}
                </p>
                <p className={`text-sm ${selected.unlocked ? 'text-yellow' : 'text-gray'}`}>
                  {selected.unlocked ? s.unlocked : s.locked}
                </p>
                {selected.title && (
                  <Button
                    variant="ghost"
                    disabled={remove.isPending}
                    aria-label={`${t.profile.goals.remove}: ${selected.title}`}
                    onClick={async () => {
                      if (await confirm(s.confirmRemove(selected.title!))) remove.mutate(selected.id);
                    }}
                  >
                    {t.profile.goals.remove}
                  </Button>
                )}
              </div>
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-4">
              <h2 className="font-menu text-2xl tracking-wide uppercase">{s.builtin}</h2>
              <Grid list={data.builtin} selected={selected.id} onSelect={setSelected} />
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-menu text-2xl tracking-wide uppercase">{s.custom}</h2>
                <Button variant="ghost" aria-expanded={adding} onClick={() => setAdding(!adding)}>
                  {adding ? t.cancel : s.add}
                </Button>
              </div>
              {adding && <AchievementForm busy={create.isPending} onSubmit={create.mutate} />}
              {data.custom.length === 0 ? (
                <p className="font-text text-gray">{s.empty}</p>
              ) : (
                <Grid list={data.custom} selected={selected.id} onSelect={setSelected} />
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
