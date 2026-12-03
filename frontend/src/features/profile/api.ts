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

export const getProgress = () => api<Progress>('GET', '/api/v1/progress');
