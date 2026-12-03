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
}

export const getProgress = () => api<Progress>('GET', '/api/v1/progress');
