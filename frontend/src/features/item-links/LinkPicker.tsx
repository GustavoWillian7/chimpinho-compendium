import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { itemKind } from '../../lib/paths';
import { t } from '../../lib/strings';
import { searchLinkTargets, type LinkedItem } from './api';

const DEBOUNCE_MS = 150;
const WIDTH = 320;
const MARGIN = 8;

/** Onde abrir: logo abaixo do cursor, sem sair da tela (no celular, ocupa a largura). */
function placement(anchor: { top: number; left: number } | null): CSSProperties {
  if (!anchor) return {};
  const width = Math.min(WIDTH, window.innerWidth - 2 * MARGIN);
  const left = Math.max(MARGIN, Math.min(anchor.left, window.innerWidth - width - MARGIN));
  return { position: 'fixed', top: anchor.top + 4, left, width };
}

/**
 * Seletor aberto ao digitar `[[` no editor: busca notas e decks pelo título.
 * Setas escolhem, Enter liga, Esc (ou clicar fora) cancela.
 */
export function LinkPicker({
  anchor,
  excludeId,
  onPick,
  onCancel,
}: {
  anchor: { top: number; left: number } | null;
  excludeId: string;
  onPick: (item: LinkedItem) => void;
  /** `refocus`: devolver o foco ao editor (Esc); clicar fora deixa o foco onde foi o clique. */
  onCancel: (refocus: boolean) => void;
}) {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(q), DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [q]);

  const results = useQuery({
    queryKey: ['link-targets', debounced, excludeId],
    queryFn: () => searchLinkTargets(debounced, excludeId),
    placeholderData: keepPreviousData,
  });
  const items = results.data ?? [];

  // Clicar fora cancela.
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) onCancel(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [onCancel]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onCancel(true);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, items.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = items[active];
      if (chosen) onPick(chosen);
    }
  };

  const optionId = (i: number) => `${listId}-${i}`;

  return (
    <div
      ref={box}
      role="dialog"
      aria-label={t.itemLinks.picker}
      style={placement(anchor)}
      className="poster-panel z-30 flex flex-col gap-2 rounded-panel border border-gray/40 p-2"
    >
      <input
        autoFocus
        role="combobox"
        aria-label={t.itemLinks.search}
        aria-expanded={items.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={items[active] ? optionId(active) : undefined}
        value={q}
        maxLength={200}
        onChange={(e) => {
          setQ(e.target.value);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
        className="min-h-11 rounded-panel border border-gray/40 bg-black px-2 font-text focus:border-yellow"
      />
      <ul id={listId} role="listbox" aria-label={t.itemLinks.results} className="max-h-64 overflow-y-auto">
        {items.map((item, i) => (
          <li
            key={item.id}
            id={optionId(i)}
            role="option"
            aria-selected={i === active}
            // mousedown: escolhe antes de o input perder o foco.
            onMouseDown={(e) => {
              e.preventDefault();
              onPick(item);
            }}
            onMouseEnter={() => setActive(i)}
            className={`flex min-h-11 cursor-pointer flex-col justify-center rounded-panel px-2 py-1 ${
              i === active ? 'bg-row text-white' : 'text-gray'
            }`}
          >
            <span className="truncate font-sub font-semibold">{item.title}</span>
            <span className="truncate text-sm text-gray">
              {itemKind(item.type)} · {item.nodeTitle}
            </span>
          </li>
        ))}
      </ul>
      {results.isError && <p className="text-sm text-yellow">{t.itemLinks.error}</p>}
      {results.isSuccess && items.length === 0 && <p className="text-sm text-gray">{t.itemLinks.none}</p>}
      <p className="text-xs text-gray">{t.itemLinks.hint}</p>
    </div>
  );
}
