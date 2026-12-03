import { useQuery } from '@tanstack/react-query';
import { t } from '../../lib/strings';
import { getHistory, getProgress, listAchievements } from './api';

/** Contagens do hub e da conclusão total, tiradas do que as outras telas já pedem. */
export function useCompletion() {
  const achievements = useQuery({
    queryKey: ['achievements'],
    queryFn: listAchievements,
    staleTime: 0,
  });
  const progress = useQuery({ queryKey: ['progress'], queryFn: getProgress, staleTime: 0 });
  const history = useQuery({ queryKey: ['history'], queryFn: getHistory, staleTime: 0 });
  const queries = [achievements, progress, history];

  let data;
  if (achievements.data && progress.data && history.data) {
    const { builtin, custom } = achievements.data;
    const tally = (list: { unlocked: boolean }[]) => ({
      done: list.filter((a) => a.unlocked).length,
      total: list.length,
    });
    const total = t.profile.ranks.length;
    const ranks = { done: Math.min(progress.data.rankIndex + 1, total), total };
    const all = tally([...builtin, ...custom]);
    const medals = { gold: 0, silver: 0, bronze: 0 };
    for (const e of history.data.history) if (e.kind === 'medal') medals[e.medal] += 1;
    data = {
      achievements: all,
      byMetric: (['cards', 'checklists', 'xp', 'days'] as const).map((metric) => ({
        metric,
        ...tally(builtin.filter((a) => a.metric === metric)),
      })),
      custom: tally(custom),
      ranks,
      medals,
      // Só entra o que tem fim: conquistas e patentes.
      percent: Math.floor(((all.done + ranks.done) / (all.total + ranks.total)) * 100),
    };
  }

  return {
    data,
    isPending: queries.some((q) => q.isPending),
    isError: queries.some((q) => q.isError),
  };
}
