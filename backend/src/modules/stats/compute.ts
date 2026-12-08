import { studyDate } from '../progress/stats.js';

/** Cartão "maduro": intervalo de 21 dias ou mais (como no Anki). */
export const MATURE_DAYS = 21;
export const CALENDAR_DAYS = 365;
export const FORECAST_DAYS = 14;
/** Nota "Errei" do FSRS (Rating.Again). */
const AGAIN = 1;

export interface ReviewEvent {
  occurredAt: Date;
  data: Record<string, unknown>;
}

export interface CardInfo {
  state: number;
  scheduledDays: number;
  dueAt: Date;
}

export interface StatsInput {
  reviews: ReviewEvent[];
  /** Datas de estudo (AAAA-MM-DD) de checklists concluídas, já sem repetir no mesmo dia. */
  checklistDates: string[];
  cards: CardInfo[];
  tz: string;
  now: Date;
  days: number;
}

/** Soma `n` dias a uma data AAAA-MM-DD. */
export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Dias seguidos com revisão. A atual vale até ontem: o dia de hoje ainda pode entrar. */
export function streaks(studied: Set<string>, today: string) {
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const date of [...studied].sort()) {
    run = prev !== null && addDays(prev, 1) === date ? run + 1 : 1;
    best = Math.max(best, run);
    prev = date;
  }
  let current = 0;
  let cursor = studied.has(today) ? today : addDays(today, -1);
  while (studied.has(cursor)) {
    current += 1;
    cursor = addDays(cursor, -1);
  }
  return { current, best };
}

/** Estágio do cartão: novo, aprendendo (inclui reaprendendo), jovem ou maduro. */
export function stageOf(c: CardInfo): 'new' | 'learning' | 'young' | 'mature' {
  if (c.state === 0) return 'new';
  if (c.state === 1 || c.state === 3) return 'learning';
  return c.scheduledDays >= MATURE_DAYS ? 'mature' : 'young';
}

export function computeStats(input: StatsInput) {
  const today = studyDate(input.now, input.tz);
  const from = addDays(today, -(input.days - 1));
  const calendarFrom = addDays(today, -(CALENDAR_DAYS - 1));

  // Revisões por dia de estudo (todas, para o calendário e a sequência).
  const byDay = new Map<string, { reviews: number; correct: number; timeMs: number }>();
  for (const e of input.reviews) {
    const date = studyDate(e.occurredAt, input.tz);
    const day = byDay.get(date) ?? { reviews: 0, correct: 0, timeMs: 0 };
    day.reviews += 1;
    if (Number(e.data.rating) !== AGAIN) day.correct += 1;
    const ms = Number(e.data.elapsedMs);
    if (Number.isFinite(ms) && ms > 0) day.timeMs += ms;
    byDay.set(date, day);
  }

  const perDay = [];
  for (let date = from; date <= today; date = addDays(date, 1)) {
    perDay.push({ date, ...(byDay.get(date) ?? { reviews: 0, correct: 0, timeMs: 0 }) });
  }
  const reviews = perDay.reduce((s, d) => s + d.reviews, 0);
  const correct = perDay.reduce((s, d) => s + d.correct, 0);

  const calendar = [];
  for (let date = calendarFrom; date <= today; date = addDays(date, 1)) {
    calendar.push({ date, reviews: byDay.get(date)?.reviews ?? 0 });
  }

  // Previsão: cartões já estudados por dia de vencimento; os atrasados contam hoje.
  const due = new Map<string, number>();
  const stages = { new: 0, learning: 0, young: 0, mature: 0 };
  for (const c of input.cards) {
    stages[stageOf(c)] += 1;
    if (c.state === 0) continue;
    const date = studyDate(c.dueAt, input.tz);
    const key = date < today ? today : date;
    due.set(key, (due.get(key) ?? 0) + 1);
  }
  const forecast = [];
  for (let i = 0; i < FORECAST_DAYS; i++) {
    const date = addDays(today, i);
    forecast.push({ date, due: due.get(date) ?? 0 });
  }

  return {
    period: { days: input.days, from, to: today },
    summary: {
      reviews,
      // null sem revisões: "0%" diria que você errou tudo.
      accuracy: reviews === 0 ? null : correct / reviews,
      timeMs: perDay.reduce((s, d) => s + d.timeMs, 0),
      studiedDays: perDay.filter((d) => d.reviews > 0).length,
      checklists: input.checklistDates.filter((d) => d >= from && d <= today).length,
    },
    streak: streaks(new Set([...byDay.keys()]), today),
    perDay,
    calendar,
    forecast,
    cards: { ...stages, total: input.cards.length },
  };
}
