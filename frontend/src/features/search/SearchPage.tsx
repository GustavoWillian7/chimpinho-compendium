import { Link, useSearchParams } from 'react-router-dom';
import { useState } from 'react';
import { Field } from '../../components/Field';
import { t } from '../../lib/strings';
import { itemPath } from '../../lib/paths';
import { parseSnippet } from './snippet';
import { useDebounced, useSearch } from './useSearch';

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const [input, setInput] = useState(params.get('q') ?? '');
  const tag = (params.get('tag') ?? '').trim().slice(0, 50);
  const q = useDebounced(input.trim(), 300).slice(0, 200);
  const search = useSearch(q, tag);
  const active = q !== '' || tag !== '';

  const updateParams = (next: { q: string; tag: string }) => {
    const p: Record<string, string> = {};
    if (next.q) p.q = next.q;
    if (next.tag) p.tag = next.tag;
    setParams(p, { replace: true });
  };

  const onChange = (value: string) => {
    setInput(value);
    updateParams({ q: value.trim(), tag });
  };

  return (
    <section className="flex flex-col gap-4">
      <h1 className="font-topic text-4xl tracking-wide text-red uppercase">{t.search.title}</h1>
      <Field
        label={t.search.label}
        type="search"
        value={input}
        maxLength={200}
        autoFocus
        onChange={(e) => onChange(e.target.value)}
      />
      {tag && (
        <p className="flex items-center gap-2 text-gray">
          {t.tags.filter}:
          <span className="inline-flex min-h-8 items-center rounded-panel border border-yellow/60 text-sm text-yellow">
            <span className="px-2">#{tag}</span>
            <button
              type="button"
              aria-label={t.tags.clearFilter}
              onClick={() => updateParams({ q: input.trim(), tag: '' })}
              className="min-h-8 min-w-8 border-l border-yellow/60 hover:text-white"
            >
              ×
            </button>
          </span>
        </p>
      )}
      {active && search.isPending && <p className="text-gray">{t.loading}</p>}
      {search.isError && (
        <p role="alert" className="text-yellow">
          {t.auth.generic}
        </p>
      )}
      {active && search.data && search.data.length === 0 && (
        <p className="font-text text-gray">{t.search.empty}</p>
      )}
      {active && search.data && search.data.length > 0 && (
        <ul className="border-y border-gray/30" aria-label={t.search.results}>
          {search.data.map((hit) => (
            <li key={hit.id} className="border-b border-gray/30 last:border-b-0">
              <Link to={itemPath(hit)} className="flex min-h-11 flex-col gap-1 py-3">
                <span className="font-sub text-lg font-semibold">{hit.title}</span>
                <span className="text-sm text-gray">
                  {hit.nodeTitle}
                  {hit.nodeArchived && ` · ${t.search.archived}`}
                </span>
                {hit.tags && hit.tags.length > 0 && (
                  <span className="text-sm text-gray">
                    {hit.tags.map((tg) => `#${tg.name}`).join(' ')}
                  </span>
                )}
                {hit.snippet && (
                  <span className="font-text text-gray">
                    {parseSnippet(hit.snippet).map((p, i) =>
                      p.match ? (
                        <mark key={i} className="bg-transparent font-semibold text-yellow">
                          {p.text}
                        </mark>
                      ) : (
                        <span key={i}>{p.text}</span>
                      ),
                    )}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
