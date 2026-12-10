import { useQueryClient } from '@tanstack/react-query';
import { useState, type ChangeEvent } from 'react';
import { Button } from '../../components/Button';
import { ApiError } from '../../lib/api';
import { t } from '../../lib/strings';
import { cardsKey, summaryKey } from '../decks/useDecks';
import { importIntoDeck, type DeckResult } from './api';
import { ImportReport, readFiles } from './ImportReport';
import { parseCardText, type FileReport, type ParsedCard } from './parse';

const pickClass =
  'flex min-h-11 cursor-pointer items-center rounded-panel border border-gray/40 px-4 font-sub font-semibold hover:border-yellow hover:text-yellow focus-within:border-yellow';

type Loaded = { cards: ParsedCard[]; reports: FileReport[]; ignored: string[] };

/** Acrescenta a um deck os cartões de arquivos de texto, com prévia. */
export function DeckImport({ deckId }: { deckId: string }) {
  const qc = useQueryClient();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [preview, setPreview] = useState<DeckResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fail = (err: unknown) =>
    setError(err instanceof ApiError && err.status === 413 ? t.cardImport.tooBig : t.auth.generic);

  const onFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    if (!input.files?.length) return;
    setBusy(true);
    setDone(null);
    setError(null);
    setPreview(null);
    try {
      const { sources, ignored } = await readFiles(input.files);
      const reports: FileReport[] = [];
      const cards: ParsedCard[] = [];
      for (const s of sources) {
        const parsed = parseCardText(s.text);
        cards.push(...parsed.cards);
        reports.push({ path: s.path, format: parsed.format, cards: parsed.cards.length, problems: parsed.problems });
      }
      setLoaded({ cards, reports, ignored });
      if (cards.length) setPreview(await importIntoDeck(deckId, { dryRun: true, cards }));
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
      input.value = '';
    }
  };

  const cancel = () => {
    setLoaded(null);
    setPreview(null);
    setError(null);
  };

  const confirm = async () => {
    if (!loaded) return;
    setBusy(true);
    setError(null);
    try {
      const r = await importIntoDeck(deckId, { dryRun: false, cards: loaded.cards });
      setDone(t.cardImport.done(r.added, r.skipped));
      cancel();
      await Promise.all([
        qc.invalidateQueries({ queryKey: cardsKey(deckId) }),
        qc.invalidateQueries({ queryKey: summaryKey }),
      ]);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-gray">{t.cardImport.deckHint}</p>
      <label className={`${pickClass} self-start`}>
        {t.cardImport.deckPick}
        <input
          type="file"
          multiple
          accept=".txt,.tsv,.csv,text/plain"
          className="sr-only"
          disabled={busy}
          onChange={(e) => void onFiles(e)}
        />
      </label>
      {busy && <p className="text-gray">{t.cardImport.reading}</p>}
      {loaded && (
        <div className="flex flex-col gap-2 rounded-panel border border-gray/30 p-3">
          {loaded.cards.length === 0 && <p className="text-yellow">{t.cardImport.nothing}</p>}
          {preview && (
            <p>
              {t.cardImport.cards(loaded.cards.length)}: {t.cardImport.groupLine(preview.added, preview.skipped)}
            </p>
          )}
          {preview?.added === 0 && <p className="text-yellow">{t.cardImport.nothingNew}</p>}
          <ImportReport reports={loaded.reports} ignored={loaded.ignored} />
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void confirm()} disabled={busy || !preview || preview.added === 0}>
              {t.cardImport.confirm(preview?.added ?? 0)}
            </Button>
            <Button variant="ghost" onClick={cancel} disabled={busy}>
              {t.cardImport.cancel}
            </Button>
          </div>
        </div>
      )}
      {done && (
        <p role="status" className="text-yellow">
          {done}
        </p>
      )}
      {error && (
        <p role="alert" className="text-yellow">
          {error}
        </p>
      )}
    </div>
  );
}
