import { api } from '../../lib/api';

export const PERIODS = [7, 30, 365] as const;
export type StatsPeriod = (typeof PERIODS)[number];

export type DayStats = { date: string; reviews: number; correct: number; timeMs: number };

export interface Stats {
  period: { days: number; from: string; to: string };
  summary: {
    reviews: number;
    /** 0 a 1; null sem revisões. */
    accuracy: number | null;
    timeMs: number;
    studiedDays: number;
    checklists: number;
  };
  streak: { current: number; best: number };
  perDay: DayStats[];
  calendar: { date: string; reviews: number }[];
  forecast: { date: string; due: number }[];
  cards: { new: number; learning: number; young: number; mature: number; total: number };
  collection: { notes: number; decks: number; checklists: number; links: number; tags: number };
  decks: { id: string; title: string }[];
  deckId: string | null;
}

export const statsPath = (days: StatsPeriod, deckId: string | null) =>
  `/api/v1/stats?days=${days}${deckId ? `&deckId=${deckId}` : ''}`;

export const getStats = (days: StatsPeriod, deckId: string | null) =>
  api<Stats>('GET', statsPath(days, deckId));
