import { api } from '../../lib/api';

export interface Progress {
  totalXp: number;
  level: number;
  xpInLevel: number;
  xpForNext: number;
  rankIndex: number;
  levelsPerRank: number;
  todayXp: number;
  dailyCap: number;
  testing: boolean;
}

export type Metric = 'cards' | 'checklists' | 'xp';
export type Period = 'day' | 'week' | 'month';

export interface Goal {
  id: string;
  title: string;
  period: Period;
  objectives: { metric: Metric; target: number; current: number }[];
  medal: 'bronze' | 'silver' | 'gold' | null;
}

export interface NewGoal {
  title: string;
  period: Period;
  objectives: { metric: Metric; target: number }[];
}

export const startXpTest = () => api('POST', '/api/v1/xp-test');
export const discardXpTest = () => api('DELETE', '/api/v1/xp-test');

export const listGoals = () => api<Goal[]>('GET', '/api/v1/goals');
export const createGoal = (goal: NewGoal) => api<{ id: string }>('POST', '/api/v1/goals', goal);
export const deleteGoal = (id: string) => api<{ id: string }>('DELETE', `/api/v1/goals/${id}`);

export interface Achievement {
  id: string;
  metric: Metric | 'days';
  target: number;
  current: number;
  unlocked: boolean;
  /** Só nas do app. */
  tier?: number;
  /** Só nas do usuário. */
  title?: string;
}

export interface NewAchievement {
  title: string;
  metric: Metric;
  target: number;
}

export const listAchievements = () =>
  api<{ builtin: Achievement[]; custom: Achievement[] }>('GET', '/api/v1/achievements');
export const createAchievement = (a: NewAchievement) =>
  api<{ id: string }>('POST', '/api/v1/achievements', a);
export const deleteAchievement = (id: string) =>
  api<{ id: string }>('DELETE', `/api/v1/achievements/${id}`);

export type HistoryEntry = { key: string; date: string } & (
  | { kind: 'level'; level: number }
  | { kind: 'achievement'; metric: Achievement['metric']; tier?: number; title?: string }
  | { kind: 'medal'; title: string; period: Period; medal: NonNullable<Goal['medal']> }
);

export const getHistory = () => api<{ history: HistoryEntry[] }>('GET', '/api/v1/history');

export const getProgress = () => api<Progress>('GET', '/api/v1/progress');
