import { useEffect, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { t } from '../../lib/strings';
import { useCompletion } from './useCompletion';

function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <div id={id} className="flex flex-col gap-2">
      <h2 className="text-center font-menu text-2xl tracking-wide uppercase">{title}</h2>
      <ul className="flex flex-col gap-1">{children}</ul>
    </div>
  );
}

function Row({ label, value, muted }: { label: string; value?: string; muted?: boolean }) {
  return (
    <li className={`flex justify-between gap-3 bg-card px-3 py-3 ${muted ? 'text-gray' : ''}`}>
      <span className="min-w-0 break-words">{label}</span>
      <span className="shrink-0">{value}</span>
    </li>
  );
}

export function CompletionPage() {
  const { data, isPending, isError } = useCompletion();
  const { hash } = useLocation();
  const loaded = Boolean(data);
  const { achievements: a, ranks: names } = t.profile;

  // A lista só existe depois da resposta: a rolagem até a seção é feita aqui.
  useEffect(() => {
    if (loaded && hash) document.getElementById(hash.slice(1))?.scrollIntoView?.();
  }, [loaded, hash]);

  return (
    <section className="flex flex-col gap-4">
      <Link to="/progress" className="self-start text-gray underline">
        {t.hub.back}
      </Link>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="font-topic text-4xl tracking-wide text-red uppercase">{t.hub.completion}</h1>
        {data && <p className="font-menu text-4xl">{data.percent}%</p>}
      </div>
      {isPending && <p className="text-gray">{t.loading}</p>}
      {isError && (
        <p role="alert" className="text-yellow">
          {t.auth.generic}
        </p>
      )}
      {data && (
        <>
          <Section title={a.title}>
            {data.byMetric.map((m) => (
              <Row key={m.metric} label={a.names[m.metric]} value={`${m.done}/${m.total}`} />
            ))}
            {data.custom.total > 0 && (
              <Row label={a.custom} value={`${data.custom.done}/${data.custom.total}`} />
            )}
          </Section>
          <Section id="ranks" title={t.hub.journey}>
            <Row label={t.hub.ranks} value={`${data.ranks.done}/${data.ranks.total}`} />
            {names.map((name, i) =>
              i < data.ranks.done ? (
                <Row key={name} label={name} value="✓" />
              ) : (
                <Row key={name} label={t.profile.unknown} muted />
              ),
            )}
          </Section>
          <Section title={t.hub.medals}>
            {(['gold', 'silver', 'bronze'] as const).map((m) => (
              <Row key={m} label={t.profile.goals.medals[m]} value={String(data.medals[m])} />
            ))}
          </Section>
        </>
      )}
    </section>
  );
}
