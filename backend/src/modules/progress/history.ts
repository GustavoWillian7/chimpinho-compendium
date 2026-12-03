import { BUILTIN_ACHIEVEMENTS, levelFor } from './rules.js';
import { medalFor, periodStart, type Period, type Totals } from './stats.js';

type Metric = keyof Totals;
type Medal = NonNullable<ReturnType<typeof medalFor>>;

export type HistoryEntry = { key: string; date: string } & (
  | { kind: 'level'; level: number }
  | { kind: 'achievement'; metric: Metric | 'days'; tier?: number; title?: string }
  | { kind: 'medal'; title: string; period: Period; medal: Medal }
);

interface Input {
  days: Map<string, Totals>;
  achievements: { id: string; title: string; metric: Metric; target: number }[];
  goals: {
    id: string;
    title: string;
    period: Period;
    objectives: { metric: Metric; target: number }[];
    /** Dia de estudo em que a meta foi criada: antes disso ela não valia. */
    createdOn: string;
  }[];
}

/** Marcos já alcançados, com o dia de cada um. Nada é guardado: tudo sai dos totais por dia. */
export function historyFrom({ days, achievements, goals }: Input): HistoryEntry[] {
  const sorted = [...days].sort(([a], [b]) => a.localeCompare(b));
  const entries = new Map<string, HistoryEntry>();
  const add = (entry: HistoryEntry) => {
    if (!entries.has(entry.key)) entries.set(entry.key, entry);
  };

  const targets = [
    ...Object.entries(BUILTIN_ACHIEVEMENTS).flatMap(([metric, list]) =>
      list.map((target, i) => ({
        key: `achievement:${metric}-${i + 1}`,
        metric: metric as Metric | 'days',
        target: target as number,
        tier: i + 1,
      })),
    ),
    ...achievements.map(({ id, ...a }) => ({ ...a, key: `achievement:${id}` })),
  ];

  const total = { cards: 0, checklists: 0, xp: 0, days: 0 };
  let level = 1;
  for (const [date, day] of sorted) {
    total.cards += day.cards;
    total.checklists += day.checklists;
    total.xp += day.xp;
    if (day.xp > 0) total.days += 1;
    for (const { target, ...a } of targets) {
      if (total[a.metric] >= target) add({ ...a, kind: 'achievement', date });
    }
    for (const reached = levelFor(total.xp).level; level < reached; ) {
      level += 1;
      add({ key: `level:${level}`, kind: 'level', level, date });
    }
  }

  for (const { id, title, period, objectives, createdOn } of goals) {
    const first = periodStart(createdOn, period);
    const sums = new Map<string, Totals>();
    for (const [date, day] of sorted) {
      const start = periodStart(date, period);
      if (start < first) continue;
      const sum = sums.get(start) ?? { cards: 0, checklists: 0, xp: 0 };
      sum.cards += day.cards;
      sum.checklists += day.checklists;
      sum.xp += day.xp;
      sums.set(start, sum);
      const done = objectives.filter((o) => sum[o.metric] >= o.target).length;
      const medal = medalFor(done, objectives.length);
      if (!medal) continue;
      // Uma entrada por período, com a melhor medalha e o dia em que ela veio.
      const slot = `${id}:${start}`;
      const previous = entries.get(slot);
      if (previous?.kind === 'medal' && previous.medal === medal) continue;
      entries.set(slot, { key: `medal:${slot}:${medal}`, kind: 'medal', title, period, medal, date });
    }
  }

  return [...entries.values()].sort((a, b) => b.date.localeCompare(a.date));
}
