import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Emblem } from '../../components/Emblem';
import { Icon } from '../../components/Icon';
import { t } from '../../lib/strings';
import { Badge } from './Badge';
import { useCompletion } from './useCompletion';

function Card({
  to,
  title,
  count,
  children,
}: {
  to: string;
  title: string;
  count?: string;
  children: ReactNode;
}) {
  return (
    <li>
      <Link
        to={to}
        className="ink-panel flex h-full flex-col items-center gap-4 border-2 border-transparent p-4 hover:border-red focus-visible:border-red"
      >
        <span aria-hidden className="flex size-24 items-center justify-center text-gray">
          {children}
        </span>
        <span className="flex w-full flex-wrap items-baseline justify-between gap-x-2">
          <span className="font-menu text-2xl tracking-wide uppercase">{title}</span>
          <span className="font-sub font-semibold">{count}</span>
        </span>
      </Link>
    </li>
  );
}

export function HubPage() {
  const { data, isPending, isError } = useCompletion();
  const medals = data ? data.medals.gold + data.medals.silver + data.medals.bronze : 0;

  return (
    <section className="flex flex-col gap-4">
      <Link to="/profile" className="self-start text-gray underline">
        {t.hub.backToProfile}
      </Link>
      <h1 className="font-topic text-4xl tracking-wide text-red uppercase">{t.hub.title}</h1>
      {isPending && <p className="text-gray">{t.loading}</p>}
      {isError && (
        <p role="alert" className="text-yellow">
          {t.auth.generic}
        </p>
      )}
      <ul className="grid gap-4 sm:grid-cols-2">
        <Card
          to="/achievements"
          title={t.profile.achievements.title}
          count={data && t.hub.count(data.achievements.done, data.achievements.total)}
        >
          <Badge metric="xp" />
        </Card>
        <Card
          to="/completion#ranks"
          title={t.hub.ranks}
          count={data && t.hub.count(data.ranks.done, data.ranks.total)}
        >
          <Emblem className="size-full" />
        </Card>
        <Card to="/log" title={t.log.title} count={data && t.hub.medalCount(medals)}>
          <span className="text-7xl">
            <Icon name="checklist" />
          </span>
        </Card>
        <Card to="/completion" title={t.hub.completion} count={data && `${data.percent}%`}>
          <Badge metric="days" />
        </Card>
      </ul>
    </section>
  );
}
