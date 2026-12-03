import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/Button';
import { t } from '../../lib/strings';
import { useSession } from '../auth/useSession';
import { AchievementsCard } from './AchievementsCard';
import { getProgress } from './api';
import { Chapter } from './Chapter';
import { GoalsSection } from './GoalsSection';
import { TestMode } from './TestMode';

export function ProfilePage() {
  const session = useSession();
  // staleTime 0: o XP muda a cada revisão feita em outra tela.
  const progress = useQuery({ queryKey: ['progress'], queryFn: getProgress, staleTime: 0 });
  const p = progress.data;
  const [showChapter, setShowChapter] = useState(false);
  const { ranks } = t.profile;
  const current = p ? Math.min(p.rankIndex, ranks.length - 1) : 0;

  return (
    <section className="flex flex-col gap-6">
      <h1 className="font-topic text-4xl tracking-wide text-red uppercase">{t.profile.title}</h1>
      {progress.isPending && <p className="text-gray">{t.loading}</p>}
      {progress.isError && (
        <p role="alert" className="text-yellow">
          {t.auth.generic}
        </p>
      )}
      {p && (
        <>
          <div className="flex flex-col gap-2 bg-card p-4">
            <p className="font-sub text-lg text-gray">{session.data?.name}</p>
            <p className="font-menu text-4xl tracking-wide uppercase">{ranks[current]}</p>
            <p className="font-sub text-lg font-semibold">{t.profile.level(p.level)}</p>
            <div
              role="progressbar"
              aria-label={t.profile.level(p.level)}
              aria-valuemin={0}
              aria-valuemax={p.xpForNext}
              aria-valuenow={p.xpInLevel}
              className="h-3 bg-meter-empty"
            >
              <div className="h-full bg-meter" style={{ width: `${(p.xpInLevel / p.xpForNext) * 100}%` }} />
            </div>
            <p className="font-text">{t.profile.toNext(p.xpInLevel, p.xpForNext)}</p>
            <p className="text-sm text-gray">
              {t.profile.total(p.totalXp)} · {t.profile.today(p.todayXp, p.dailyCap)}
            </p>
            <Button variant="ghost" className="self-start" onClick={() => setShowChapter(true)}>
              {t.profile.seeChapter}
            </Button>
          </div>
          {showChapter && <Chapter rankIndex={current} onClose={() => setShowChapter(false)} />}
          <p className="font-text text-gray">{t.profile.rules}</p>
          <Link to="/log" className="flex flex-col gap-1 bg-card p-4">
            <span className="font-menu text-2xl tracking-wide uppercase">{t.log.title}</span>
            <span className="text-sm text-gray">{t.log.hint}</span>
          </Link>
          <AchievementsCard />
          <GoalsSection />
          <TestMode testing={p.testing} />
          <div className="flex flex-col gap-2">
            <h2 className="font-menu text-2xl tracking-wide uppercase">{t.profile.ranksTitle}</h2>
            <ul className="divide-y divide-gray/30 border-y border-gray/30">
              {ranks.map((name, i) => (
                <li
                  key={name}
                  aria-current={i === current ? 'true' : undefined}
                  className={`flex justify-between gap-2 py-2 font-sub text-lg ${
                    i === current ? 'text-yellow' : i > current ? 'text-gray' : ''
                  }`}
                >
                  {/* As patentes ainda não alcançadas ficam escondidas. */}
                  <span className="font-semibold">{i > current ? t.profile.unknown : name}</span>
                  <span>{t.profile.fromLevel(i * p.levelsPerRank + 1)}</span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}
