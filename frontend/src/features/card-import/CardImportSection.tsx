import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type ChangeEvent } from 'react';
import { Button } from '../../components/Button';
import { inputClass } from '../../components/TitleEditor';
import { ApiError } from '../../lib/api';
import { t } from '../../lib/strings';
import type { TopicNode } from '../tree/api';
import { useTree } from '../tree/useTree';
import { importTree, type TreeResult } from './api';
import { ImportReport, readFiles } from './ImportReport';
import { groupFiles, type FileReport, type ImportGroup } from './parse';

const flatten = (nodes: TopicNode[], depth = 0): { id: string; label: string }[] =>
  nodes.flatMap((n) => [
    { id: n.id, label: '  '.repeat(depth) + n.title },
    ...flatten(n.children, depth + 1),
  ]);

const fileClass = 'sr-only';
const pickClass =
  'flex min-h-11 cursor-pointer items-center rounded-panel border border-gray/40 px-4 font-sub font-semibold hover:border-yellow hover:text-yellow focus-within:border-yellow';

type Loaded = { groups: ImportGroup[]; reports: FileReport[]; ignored: string[] };

const errorText = (err: unknown) =>
  err instanceof ApiError && err.status === 413 ? t.cardImport.tooBig : t.auth.generic;

/** Configurações > importar cartões de uma pasta ou de arquivos soltos, com prévia. */
export function CardImportSection() {
  const qc = useQueryClient();
  const tree = useTree();
  const [parentId, setParentId] = useState('');
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [preview, setPreview] = useState<TreeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const payload = (data: Loaded, parent: string, dryRun: boolean) => ({
    parentId: parent || null,
    dryRun,
    groups: data.groups.map(({ topics, deck, cards }) => ({ topics, deck, cards })),
  });

  // Prévia no servidor: ele diz o que já existe (tópicos, decks, cartões repetidos).
  // Só vale a resposta do pedido mais recente (o tópico pode mudar no meio).
  const request = useRef(0);
  const runPreview = async (data: Loaded, parent: string) => {
    const id = ++request.current;
    setPreview(null);
    setError(null);
    if (data.groups.length === 0) return;
    try {
      const r = await importTree(payload(data, parent, true));
      if (id === request.current) setPreview(r);
    } catch (err) {
      if (id === request.current) setError(errorText(err));
    }
  };

  const onParent = (value: string) => {
    setParentId(value);
    if (loaded) void runPreview(loaded, value);
  };

  const onFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    if (!input.files?.length) return;
    setBusy(true);
    setDone(null);
    setError(null);
    setPreview(null);
    try {
      const { sources, ignored } = await readFiles(input.files);
      const data = { ...groupFiles(sources), ignored };
      setLoaded(data);
      await runPreview(data, parentId);
    } catch {
      setError(t.auth.generic);
    } finally {
      setBusy(false);
      input.value = ''; // permite escolher a mesma pasta de novo
    }
  };

  const cancel = () => {
    request.current++;
    setLoaded(null);
    setPreview(null);
    setError(null);
  };

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      if (!loaded) return;
      const r = await importTree(payload(loaded, parentId, false));
      setDone(t.cardImport.done(r.added, r.skipped));
      cancel();
      await qc.invalidateQueries();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const topics = flatten(tree.data ?? []);

  return (
    <section aria-labelledby="card-import-title" className="flex flex-col gap-3">
      <h2 id="card-import-title" className="font-sub text-xl font-semibold">
        {t.cardImport.title}
      </h2>
      <p className="font-text text-gray">{t.cardImport.hint}</p>
      <label className="flex flex-col gap-1">
        <span className="text-sm text-gray">{t.cardImport.parent}</span>
        <select
          value={parentId}
          onChange={(e) => onParent(e.target.value)}
          disabled={busy}
          className={inputClass}
        >
          <option value="">{t.cardImport.root}</option>
          {topics.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap gap-2">
        <label className={pickClass}>
          {t.cardImport.pickFolder}
          <input
            type="file"
            multiple
            className={fileClass}
            disabled={busy}
            onChange={(e) => void onFiles(e)}
            // Escolha de pasta: atributo fora do padrão, mas aceito por todos os navegadores atuais.
            {...{ webkitdirectory: '', directory: '' }}
          />
        </label>
        <label className={pickClass}>
          {t.cardImport.pickFiles}
          <input
            type="file"
            multiple
            accept=".txt,.tsv,.csv,text/plain"
            className={fileClass}
            disabled={busy}
            onChange={(e) => void onFiles(e)}
          />
        </label>
      </div>

      {busy && <p className="text-gray">{t.cardImport.reading}</p>}

      {loaded && (
        <div className="flex flex-col gap-3 rounded-panel border border-gray/30 p-3">
          <h3 className="font-sub font-semibold">{t.cardImport.preview}</h3>
          {loaded.groups.length === 0 && <p className="text-yellow">{t.cardImport.nothing}</p>}
          {loaded.groups.length > 0 && !preview && !error && <p className="text-gray">{t.loading}</p>}
          {preview && (
            <>
              <ul className="flex flex-col gap-1">
                {preview.groups.map((g, i) => (
                  <li key={i} className="break-words">
                    <span className="text-gray">{[...g.topics, ''].join(' › ')}</span>
                    <span className="font-semibold">{g.deck}</span>
                    {g.newDeck && <span className="text-gray"> ({t.cardImport.newDeck})</span>}
                    {': '}
                    {t.cardImport.groupLine(g.added, g.skipped)}
                  </li>
                ))}
              </ul>
              {preview.topicsCreated > 0 && (
                <p className="text-sm text-gray">{t.cardImport.newTopics(preview.topicsCreated)}</p>
              )}
              {preview.added === 0 && <p className="text-yellow">{t.cardImport.nothingNew}</p>}
            </>
          )}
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
    </section>
  );
}
