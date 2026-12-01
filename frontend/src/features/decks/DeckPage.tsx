import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/Button';
import { t } from '../../lib/strings';
import type { Card } from './api';
import { FavoriteButton } from '../tags/FavoriteButton';
import { TagEditor } from '../tags/TagEditor';
import { useItemFavorite } from '../tags/useTags';
import { formatInterval } from './interval';
import { useCards, useDeck, useDeckMutations, useSummary } from './useDecks';

type Mutations = ReturnType<typeof useDeckMutations>;

const inputClass =
  'min-h-11 w-full rounded-panel border border-gray/40 bg-black px-3 py-2 text-white focus:border-yellow';

function TextArea({
  label,
  value,
  onChange,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoFocus?: boolean;
}) {
  return (
    <label className="flex flex-1 flex-col gap-1">
      <span className="text-sm text-gray">{label}</span>
      <textarea
        rows={2}
        value={value}
        autoFocus={autoFocus}
        maxLength={10_000}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputClass} resize-y font-text`}
      />
    </label>
  );
}

/** Formulário de frente/verso, usado para criar e para editar. */
function CardForm({
  initial = { front: '', back: '' },
  submitLabel,
  onSubmit,
  onCancel,
  busy,
  autoFocus,
  labels = { front: t.decks.front, back: t.decks.back },
  children,
}: {
  initial?: { front: string; back: string };
  labels?: { front: string; back: string };
  submitLabel: string;
  onSubmit: (v: { front: string; back: string }) => Promise<unknown>;
  onCancel?: () => void;
  busy: boolean;
  autoFocus?: boolean;
  children?: ReactNode;
}) {
  const [front, setFront] = useState(initial.front);
  const [back, setBack] = useState(initial.back);
  const [focusKey, setFocusKey] = useState(0);
  const valid = front.trim() !== '' && back.trim() !== '';

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!valid) return;
    await onSubmit({ front: front.trim(), back: back.trim() });
    if (!onCancel) {
      // Criação: limpa e volta para a frente, para emendar a próxima carta.
      setFront('');
      setBack('');
      setFocusKey((k) => k + 1);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-3">
      {children}
      <div className="flex flex-col gap-3 md:flex-row">
        <TextArea
          key={focusKey}
          label={labels.front}
          value={front}
          onChange={setFront}
          autoFocus={autoFocus || focusKey > 0}
        />
        <TextArea label={labels.back} value={back} onChange={setBack} />
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={!valid || busy}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            {t.cancel}
          </Button>
        )}
      </div>
    </form>
  );
}

function stateLabel(card: Card) {
  if (card.state === 0) return t.decks.state[0];
  const due = new Date(card.dueAt).getTime();
  const when = due <= Date.now() ? t.decks.dueNow : t.decks.dueIn(formatInterval(card.dueAt));
  return `${t.decks.state[card.state]} · ${when}`;
}

function CardRow({ card, m }: { card: Card; m: Mutations }) {
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <li className="border-b border-gray/30 py-3 last:border-b-0">
        <CardForm
          initial={card}
          labels={{ front: t.decks.editFront, back: t.decks.editBack }}
          submitLabel={t.decks.saveCard}
          busy={m.editCard.isPending}
          autoFocus
          onCancel={() => setEditing(false)}
          onSubmit={(v) =>
            m.editCard.mutateAsync({ id: card.id, ...v }).then(() => setEditing(false))
          }
        />
      </li>
    );
  }

  return (
    <li className="flex items-start gap-1 border-b border-gray/30 py-2 last:border-b-0">
      <div className="min-w-0 flex-1 py-1">
        <p className="font-sub text-lg font-semibold break-words whitespace-pre-wrap">
          {card.front}
        </p>
        <p className="font-text break-words whitespace-pre-wrap text-gray">{card.back}</p>
        <p className="mt-1 text-sm text-gray">{stateLabel(card)}</p>
      </div>
      <button
        type="button"
        aria-label={`${t.decks.editCard}: ${card.front}`}
        onClick={() => setEditing(true)}
        className="min-h-11 min-w-11 text-gray hover:text-yellow"
      >
        ✎
      </button>
      <button
        type="button"
        aria-label={`${t.decks.deleteCard}: ${card.front}`}
        disabled={m.removeCard.isPending}
        onClick={() => {
          if (window.confirm(t.decks.confirmDeleteCard)) m.removeCard.mutate(card.id);
        }}
        className="min-h-11 min-w-11 text-gray hover:text-white disabled:opacity-30"
      >
        ✕
      </button>
    </li>
  );
}

function TitleEditor({ title, onSave }: { title: string; onSave: (v: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(title);
  if (!editing) {
    return (
      <div className="flex items-center gap-2">
        <h1 className="min-w-0 flex-1 font-topic text-4xl tracking-wide break-words text-red uppercase">
          {title}
        </h1>
        <button
          type="button"
          aria-label={t.decks.rename}
          onClick={() => {
            setValue(title);
            setEditing(true);
          }}
          className="min-h-11 min-w-11 text-gray hover:text-yellow"
        >
          ✎
        </button>
      </div>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim()) {
          onSave(value.trim());
          setEditing(false);
        }
      }}
      className="flex gap-2"
    >
      <input
        autoFocus
        aria-label={t.decks.deckTitle}
        value={value}
        maxLength={255}
        onChange={(e) => setValue(e.target.value)}
        className={`${inputClass} min-w-0 flex-1`}
      />
      <Button type="submit">{t.save}</Button>
      <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
        {t.cancel}
      </Button>
    </form>
  );
}

function NewPerDay({ value, onSave }: { value: number; onSave: (n: number) => void }) {
  const [draft, setDraft] = useState(String(value));
  const n = Number(draft);
  const valid = draft !== '' && Number.isInteger(n) && n >= 0 && n <= 1000;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && n !== value) onSave(n);
      }}
      className="flex items-end gap-2"
    >
      <label className="flex flex-col gap-1">
        <span className="text-sm text-gray">{t.decks.newPerDay}</span>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={1000}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className={`${inputClass} w-28`}
        />
      </label>
      <Button type="submit" variant="ghost" disabled={!valid || n === value}>
        {t.save}
      </Button>
    </form>
  );
}

export function DeckPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const deck = useDeck(id);
  const cards = useCards(id);
  const summary = useSummary();
  const m = useDeckMutations(id);
  const favorite = useItemFavorite(id);

  if (deck.isPending) return <p className="text-gray">{t.loading}</p>;
  if (deck.isError || deck.data.type !== 'flashcard_deck') {
    return <p className="text-gray">{t.notes.notFound}</p>;
  }

  const d = deck.data;
  const today = summary.data?.decks.find((s) => s.deckId === id);
  const pending = today ? today.due + today.new : 0;

  const remove = () => {
    if (!window.confirm(t.decks.confirmDelete(d.title))) return;
    m.remove.mutate(undefined, { onSuccess: () => navigate(`/topics/${d.nodeId}`) });
  };

  return (
    <section className="flex flex-col gap-5">
      <Link to={`/topics/${d.nodeId}`} className="min-h-11 py-2 text-gray hover:text-yellow">
        ← {t.notes.back}
      </Link>
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <TitleEditor title={d.title} onSave={(title) => m.update.mutate({ title })} />
        </div>
        <FavoriteButton
          favorite={d.favorite}
          title={d.title}
          onChange={(v) => favorite.mutateAsync(v)}
        />
      </div>
      <TagEditor key={d.id} itemId={d.id} tags={d.tags} />

      <div className="flex flex-wrap items-center justify-between gap-3 border-y border-gray/30 py-3">
        <p className="text-gray">
          {t.decks.cardsCount(cards.data?.length ?? 0)}
          {pending === 0 && cards.data && cards.data.length > 0 && ` · ${t.decks.nothingToday}`}
        </p>
        {pending > 0 ? (
          <Link
            to={`/review?deckId=${id}`}
            className="flex min-h-11 items-center rounded-panel bg-red px-4 font-sub font-semibold text-white hover:bg-terracotta"
          >
            {t.decks.reviewCount(pending)}
          </Link>
        ) : (
          <Button disabled>{t.decks.review}</Button>
        )}
      </div>

      <CardForm
        submitLabel={t.decks.addCard}
        busy={m.addCard.isPending}
        onSubmit={(v) => m.addCard.mutateAsync(v)}
      />

      {cards.isPending && <p className="text-gray">{t.loading}</p>}
      {(cards.isError || m.addCard.isError || m.editCard.isError || m.removeCard.isError) && (
        <p role="alert" className="text-yellow">
          {t.notes.actionError}
        </p>
      )}
      {cards.data && cards.data.length === 0 && (
        <p className="font-text text-gray">{t.decks.noCards}</p>
      )}
      {cards.data && cards.data.length > 0 && (
        <ul className="border-y border-gray/30">
          {cards.data.map((c) => (
            <CardRow key={c.id} card={c} m={m} />
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-end justify-between gap-4 border-t border-gray/30 pt-4">
        <NewPerDay
          key={d.settings.newPerDay}
          value={d.settings.newPerDay}
          onSave={(newPerDay) => m.update.mutate({ settings: { newPerDay } })}
        />
        <Button variant="ghost" onClick={remove} disabled={m.remove.isPending}>
          {t.decks.delete}
        </Button>
      </div>
    </section>
  );
}
