import { useQueryClient } from '@tanstack/react-query';
import { useState, type ChangeEvent } from 'react';
import { ApiError, api } from '../../lib/api';
import { t } from '../../lib/strings';

type Imported = { nodes: number; items: number; cards: number; inTrash: number };

const linkClass =
  'flex min-h-11 items-center rounded-panel border border-gray/40 px-4 font-sub font-semibold hover:border-yellow hover:text-yellow';

export function DataSection() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setBusy(true);
    setResult(null);
    setError(null);
    try {
      const backup: unknown = JSON.parse(await file.text());
      const done = await api<Imported>('POST', '/api/v1/import', backup);
      setResult(t.data.imported(done.nodes, done.items, done.cards, done.inTrash));
      await qc.invalidateQueries();
    } catch (err) {
      const invalid = err instanceof SyntaxError || (err instanceof ApiError && err.status === 400);
      const tooBig = err instanceof ApiError && err.status === 413;
      setError(tooBig ? t.data.tooBig : invalid ? t.data.invalid : t.auth.generic);
    } finally {
      setBusy(false);
      input.value = ''; // permite escolher o mesmo arquivo de novo
    }
  };

  return (
    <section aria-labelledby="data-title" className="flex flex-col gap-3">
      <h2 id="data-title" className="font-sub text-xl font-semibold">
        {t.data.title}
      </h2>
      <p className="font-text text-gray">{t.data.hint}</p>
      <div className="flex flex-wrap gap-2">
        <a href="/api/v1/export" download className={linkClass}>
          {t.data.exportJson}
        </a>
        <a href="/api/v1/export/markdown" download className={linkClass}>
          {t.data.exportMarkdown}
        </a>
      </div>
      <label className="flex flex-col gap-1">
        <span className="text-sm text-gray">{t.data.import}</span>
        <input
          type="file"
          accept="application/json,.json"
          disabled={busy}
          onChange={(e) => void onFile(e)}
          className="min-h-11 file:mr-3 file:min-h-11 file:rounded-panel file:border file:border-gray/40 file:bg-black file:px-4 file:text-white"
        />
      </label>
      {busy && <p className="text-gray">{t.loading}</p>}
      {result && (
        <p role="status" className="text-yellow">
          {result}
        </p>
      )}
      {error && (
        <p role="alert" className="text-yellow">
          {error}
        </p>
      )}
    </section>
  );
}
