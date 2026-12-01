import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/Button';
import { useConfirm } from '../../components/ConfirmDialog';
import { inputClass, TitleEditor } from '../../components/TitleEditor';
import { ApiError } from '../../lib/api';
import { t } from '../../lib/strings';
import { hostname, normalizeUrl, safeHref } from '../../lib/url';
import { FavoriteButton } from '../tags/FavoriteButton';
import { TagEditor } from '../tags/TagEditor';
import { useItemFavorite } from '../tags/useTags';
import { deleteLink, getLink, updateLink, type LinkContent, type LinkItem } from './api';

const pageKey = (id: string) => ['itemPage', id] as const;

function LinkEditor({ link }: { link: LinkItem }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const favorite = useItemFavorite(link.id);
  const [url, setUrl] = useState(link.content.url);
  const [description, setDescription] = useState(link.content.description ?? '');
  const [invalid, setInvalid] = useState(false);
  const { confirm, dialog } = useConfirm();

  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: pageKey(link.id) }),
      qc.invalidateQueries({ queryKey: ['items', 'node'] }),
      qc.invalidateQueries({ queryKey: ['search'] }),
      qc.invalidateQueries({ queryKey: ['favorites'] }),
    ]);

  const update = useMutation({
    mutationFn: (patch: { title?: string; content?: LinkContent }) => updateLink(link.id, patch),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: () => deleteLink(link.id),
    onSuccess: () => {
      void refresh();
      navigate(`/topics/${link.nodeId}`);
    },
  });

  const href = safeHref(link.content.url);
  const dirty =
    normalizeUrl(url) !== link.content.url || description !== (link.content.description ?? '');

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const next = normalizeUrl(url);
    if (!safeHref(next)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setUrl(next);
    update.mutate({
      content: {
        type: 'link',
        url: next,
        ...(description.trim() && { description: description.trim() }),
      },
    });
  };

  const serverRejected =
    update.error instanceof ApiError && update.error.status === 400 && !invalid;

  return (
    <section className="flex flex-col gap-5">
      {dialog}
      <Link to={`/topics/${link.nodeId}`} className="min-h-11 py-2 text-gray hover:text-yellow">
        ← {t.notes.back}
      </Link>
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <TitleEditor
            title={link.title}
            renameLabel={t.links.rename}
            inputLabel={t.links.linkTitle}
            onSave={(title) => update.mutate({ title })}
          />
        </div>
        <FavoriteButton
          favorite={link.favorite}
          title={link.title}
          onChange={(v) => favorite.mutateAsync(v)}
        />
      </div>
      <TagEditor key={link.id} itemId={link.id} tags={link.tags} />

      {href && (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-11 items-center gap-2 self-start rounded-panel bg-red px-4 font-sub font-semibold text-white hover:bg-terracotta"
        >
          {t.links.open} ↗<span className="font-normal opacity-80">{hostname(href)}</span>
        </a>
      )}

      <form onSubmit={submit} className="flex flex-col gap-3 border-t border-gray/30 pt-4">
        <label className="flex flex-col gap-1">
          <span className="text-sm text-gray">{t.links.url}</span>
          <input
            type="text"
            inputMode="url"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            value={url}
            maxLength={2048}
            onChange={(e) => setUrl(e.target.value)}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-gray">{t.links.description}</span>
          <textarea
            rows={3}
            value={description}
            maxLength={5000}
            onChange={(e) => setDescription(e.target.value)}
            className={`${inputClass} resize-y font-text`}
          />
        </label>
        {(invalid || serverRejected) && (
          <p role="alert" className="text-yellow">
            {t.links.invalidUrl}
          </p>
        )}
        {update.isError && !serverRejected && !invalid && (
          <p role="alert" className="text-yellow">
            {t.notes.actionError}
          </p>
        )}
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={!dirty || update.isPending}>
            {t.save}
          </Button>
          {update.isSuccess && !dirty && <span className="text-sm text-gray">{t.links.saved}</span>}
        </div>
      </form>

      <div className="flex justify-end border-t border-gray/30 pt-4">
        <Button
          variant="ghost"
          disabled={remove.isPending}
          onClick={async () => {
            if (await confirm(t.links.confirmDelete(link.title))) remove.mutate();
          }}
        >
          {t.links.delete}
        </Button>
      </div>
    </section>
  );
}

export function LinkPage() {
  const { id = '' } = useParams();
  const query = useQuery({ queryKey: pageKey(id), queryFn: () => getLink(id), gcTime: 0 });
  if (query.isPending) return <p className="text-gray">{t.loading}</p>;
  if (query.isError || query.data.type !== 'link') {
    return <p className="text-gray">{t.notes.notFound}</p>;
  }
  return <LinkEditor key={query.data.id} link={query.data} />;
}
