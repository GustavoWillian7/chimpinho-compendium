import { useId, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../lib/strings';
import { MAX_TAG_LENGTH, MAX_TAGS, tagSearchPath, type TagRef } from './api';
import { useSetItemTags, useTagList } from './useTags';

const sameName = (a: string, b: string) =>
  a.localeCompare(b, 'pt-BR', { sensitivity: 'accent' }) === 0;

/** Tags de uma nota ou deck: chips com remover e campo com sugestões. Salva a cada mudança. */
export function TagEditor({ itemId, tags }: { itemId: string; tags: TagRef[] }) {
  const listId = useId();
  const suggestions = useTagList();
  const save = useSetItemTags(itemId);
  // Nomes mostrados agora (atualizados na hora; o servidor confirma depois).
  const [names, setNames] = useState(() => tags.map((tag) => tag.name));
  const [input, setInput] = useState('');
  const [error, setError] = useState(false);

  const commit = (next: string[]) => {
    const previous = names;
    setNames(next);
    setError(false);
    save.mutate(next, {
      onSuccess: (saved) => setNames(saved.map((tag) => tag.name)),
      onError: () => {
        setNames(previous);
        setError(true);
      },
    });
  };

  const add = (raw: string) => {
    const name = raw.trim().slice(0, MAX_TAG_LENGTH);
    setInput('');
    if (!name || names.length >= MAX_TAGS || names.some((n) => sameName(n, name))) return;
    // Reaproveita a grafia de uma tag que já existe.
    const existing = suggestions.data?.find((s) => sameName(s.name, name));
    commit([...names, existing?.name ?? name]);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      add(input);
    } else if (e.key === 'Backspace' && input === '' && names.length > 0) {
      commit(names.slice(0, -1));
    }
  };

  const options = (suggestions.data ?? []).filter((s) => !names.some((n) => sameName(n, s.name)));

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-1">
        <ul aria-label={t.tags.label} className="contents">
          {names.map((name) => (
            <li
              key={name}
              className="inline-flex min-h-8 items-center rounded-panel border border-gray/40 text-sm text-gray"
            >
              <Link to={tagSearchPath(name)} className="px-2 hover:text-yellow">
                #{name}
              </Link>
              <button
                type="button"
                aria-label={`${t.tags.remove}: ${name}`}
                onClick={() => commit(names.filter((n) => n !== name))}
                className="min-h-8 min-w-8 border-l border-gray/40 hover:text-white"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
        {names.length < MAX_TAGS && (
          <input
            aria-label={t.tags.add}
            placeholder={t.tags.placeholder}
            list={listId}
            value={input}
            maxLength={MAX_TAG_LENGTH}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            onBlur={() => input.trim() && add(input)}
            className="min-h-8 min-w-32 flex-1 bg-transparent px-1 text-sm focus:outline-none"
          />
        )}
        <datalist id={listId}>
          {options.map((s) => (
            <option key={s.id} value={s.name} />
          ))}
        </datalist>
      </div>
      {error && (
        <p role="alert" className="text-sm text-yellow">
          {t.tags.saveError}
        </p>
      )}
    </div>
  );
}
