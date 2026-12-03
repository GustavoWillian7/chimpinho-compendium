import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { t } from '../../lib/strings';
import { listAchievements } from './api';

const s = t.profile.achievements;

export function AchievementsCard() {
  const query = useQuery({ queryKey: ['achievements'], queryFn: listAchievements, staleTime: 0 });
  const all = query.data ? [...query.data.builtin, ...query.data.custom] : [];

  return (
    <Link to="/achievements" className="flex flex-col gap-1 bg-card p-4">
      <span className="font-menu text-2xl tracking-wide uppercase">{s.title}</span>
      {query.data && (
        <span className="text-sm text-gray">
          {s.count(all.filter((a) => a.unlocked).length, all.length)}
        </span>
      )}
    </Link>
  );
}
