import { t } from '../../lib/strings';
import type { Achievement, HistoryEntry } from './api';

export const ROMAN = ['I', 'II', 'III', 'IV'];

export const achievementName = (a: {
  metric: Achievement['metric'];
  tier?: number;
  title?: string;
}) => a.title ?? `${t.profile.achievements.names[a.metric]} ${ROMAN[(a.tier ?? 1) - 1]}`;

export function entryText(e: HistoryEntry): string {
  if (e.kind === 'level') return t.log.level(e.level);
  if (e.kind === 'achievement') return t.log.achievement(achievementName(e));
  return t.log.medal(t.profile.goals.medals[e.medal], e.title);
}
