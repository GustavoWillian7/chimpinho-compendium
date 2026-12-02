import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { t } from '../../lib/strings';
import { getVersion, listVersions } from './api';

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

/** Versões anteriores da nota: escolher mostra o texto; restaurar fica por conta da página. */
export function VersionHistory({
  noteId,
  disabled,
  onRestore,
}: {
  noteId: string;
  disabled: boolean;
  onRestore: (versionId: string) => Promise<void>;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const versions = useQuery({
    queryKey: ['versions', noteId],
    queryFn: () => listVersions(noteId),
    gcTime: 0,
  });
  const preview = useQuery({
    queryKey: ['version', noteId, selected],
    queryFn: () => getVersion(noteId, selected!),
    enabled: selected !== null,
  });
  const restore = useMutation({
    mutationFn: onRestore,
    onSuccess: () => {
      setSelected(null);
      return versions.refetch();
    },
  });

  return (
    <section
      aria-label={t.history.title}
      className="flex flex-col gap-2 rounded-panel border border-gray/30 bg-panel p-3"
    >
      <p className="text-sm text-gray">{t.history.hint}</p>
      {versions.isPending && <p className="text-gray">{t.loading}</p>}
      {(versions.isError || preview.isError || restore.isError) && (
        <p role="alert" className="text-yellow">
          {t.auth.generic}
        </p>
      )}
      {versions.data?.length === 0 && <p className="font-text text-gray">{t.history.empty}</p>}
      <ul className="max-h-60 overflow-y-auto">
        {versions.data?.map((v) => (
          <li key={v.id}>
            <button
              type="button"
              aria-pressed={selected === v.id}
              onClick={() => setSelected(v.id)}
              className={`min-h-11 w-full truncate px-2 text-left ${
                selected === v.id ? 'text-yellow' : 'hover:text-yellow'
              }`}
            >
              {formatDate(v.createdAt)} · {v.title}
            </button>
          </li>
        ))}
      </ul>
      {selected && preview.data && (
        <>
          <p className="max-h-60 overflow-y-auto border-t border-gray/30 pt-2 font-text whitespace-pre-wrap">
            {preview.data.text}
          </p>
          <Button
            className="self-start"
            disabled={disabled || restore.isPending}
            onClick={() => restore.mutate(selected)}
          >
            {t.history.restore}
          </Button>
        </>
      )}
    </section>
  );
}
