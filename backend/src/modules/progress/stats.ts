import { startOfStudyDay } from '../cards/study-day.js';
import { DAILY_XP_CAP, XP_BY_EVENT } from './rules.js';

export interface StudyEvent {
  type: string;
  occurredAt: Date;
  itemId: string | null;
  data: Record<string, unknown>;
}

export type Totals = { cards: number; checklists: number; xp: number };
export type Period = 'day' | 'week' | 'month';

/** Data (AAAA-MM-DD) do dia de estudo que contém `instant`. */
export function studyDate(instant: Date, tz: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(startOfStudyDay(instant, tz));
}

/** Primeiro dia do período que contém `today`. A semana começa na segunda. */
export function periodStart(today: string, period: Period): string {
  if (period === 'day') return today;
  if (period === 'month') return `${today.slice(0, 8)}01`;
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

/** O que cada dia de estudo rendeu, já com o teto de XP e sem checklist repetida. */
export function dailyTotals(events: StudyEvent[], tz: string) {
  const days = new Map<string, Totals>();
  const checklists = new Set<string>();
  for (const e of events) {
    const date = studyDate(e.occurredAt, tz);
    if (e.type === 'checklist_completed') {
      const key = `${date} ${e.data.checklistId ?? e.itemId}`;
      if (checklists.has(key)) continue;
      checklists.add(key);
    }
    const day = days.get(date) ?? { cards: 0, checklists: 0, xp: 0 };
    if (e.type === 'card_reviewed') day.cards += 1;
    if (e.type === 'checklist_completed') day.checklists += 1;
    day.xp = Math.min(DAILY_XP_CAP, day.xp + (XP_BY_EVENT[e.type] ?? 0));
    days.set(date, day);
  }
  return days;
}

export function totalsSince(days: Map<string, Totals>, from: string): Totals {
  const sum = { cards: 0, checklists: 0, xp: 0 };
  for (const [date, day] of days) {
    if (date < from) continue;
    sum.cards += day.cards;
    sum.checklists += day.checklists;
    sum.xp += day.xp;
  }
  return sum;
}

/** Cumprir tudo dá ouro; faltando um objetivo, prata; faltando dois, bronze. */
export function medalFor(done: number, total: number) {
  if (done === 0) return null;
  return (['gold', 'silver', 'bronze'] as const)[total - done] ?? null;
}
