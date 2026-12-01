import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/Button';
import { t } from '../../lib/strings';
import { ANSWERS, getQueue, reviewCard, type Answer } from './api';
import { formatInterval } from './interval';
import { cardsKey, summaryKey } from './useDecks';

const answerStyle: Record<Answer, string> = {
  again: 'border-red text-white hover:bg-red',
  hard: 'border-gray/60 text-white hover:border-yellow',
  good: 'border-yellow text-yellow hover:bg-yellow hover:text-black',
  easy: 'border-gray/60 text-white hover:border-yellow',
};

export function ReviewPage() {
  const [params] = useSearchParams();
  const deckId = params.get('deckId') ?? undefined;
  const qc = useQueryClient();
  const queue = useQuery({
    queryKey: ['review', 'queue', deckId ?? 'all'],
    queryFn: () => getQueue(deckId),
    gcTime: 0,
  });

  // Respondidas desde a última busca da fila. Quando a fila local esvazia, busca de novo:
  // cartas em aprendizado que vencem em minutos voltam no fim.
  const [answered, setAnswered] = useState<ReadonlySet<string>>(new Set());
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [doneCount, setDoneCount] = useState(0);
  const shownAt = useRef(0);

  const remaining = (queue.data?.cards ?? []).filter((c) => !answered.has(c.id));
  const card = remaining[0];

  // Início do tempo de resposta desta carta.
  useEffect(() => {
    shownAt.current = performance.now();
  }, [card?.id]);

  const answer = useCallback(
    async (a: Answer) => {
      if (!card || busy) return;
      setBusy(true);
      setError(false);
      try {
        await reviewCard(card.id, a, performance.now() - shownAt.current);
        setDoneCount((n) => n + 1);
        setRevealed(false);
        void qc.invalidateQueries({ queryKey: summaryKey });
        void qc.invalidateQueries({ queryKey: cardsKey(card.deckId) });
        if (remaining.length > 1) {
          setAnswered((s) => new Set(s).add(card.id));
        } else {
          await queue.refetch();
          setAnswered(new Set());
        }
      } catch {
        setError(true);
      } finally {
        setBusy(false);
      }
    },
    [card, busy, qc, remaining.length, queue],
  );

  // Atalhos: espaço/Enter mostra a resposta; 1–4 respondem.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select')) return;
      if (!revealed && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        setRevealed(true);
      } else if (revealed && ['1', '2', '3', '4'].includes(e.key)) {
        void answer(ANSWERS[Number(e.key) - 1]!);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [revealed, answer]);

  const backTo = deckId ? `/decks/${deckId}` : '/';

  return (
    <section className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-2">
        <Link to={backTo} className="min-h-11 py-2 text-gray hover:text-yellow">
          ← {t.review.back}
        </Link>
        {card && <p className="text-sm text-gray">{t.review.remaining(remaining.length)}</p>}
      </div>
      <h1 className="font-topic text-4xl tracking-wide text-red uppercase">
        {t.review.title}
        {!deckId && (
          <span className="ml-3 font-sub text-lg text-gray normal-case">{t.review.all}</span>
        )}
      </h1>

      {queue.isPending && <p className="text-gray">{t.loading}</p>}
      {queue.isError && (
        <p role="alert" className="text-yellow">
          {t.auth.generic}
        </p>
      )}

      {queue.data && !card && (
        <div className="flex flex-col items-start gap-3 border-y border-gray/30 py-6">
          <p className="font-sub text-xl font-semibold">{t.review.done}</p>
          {doneCount > 0 && <p className="text-gray">{t.review.doneCount(doneCount)}</p>}
          <Link to={backTo} className="min-h-11 py-2 text-yellow">
            ← {t.review.back}
          </Link>
        </div>
      )}

      {card && (
        <article className="flex flex-col gap-4 rounded-panel border border-gray/30 bg-panel p-5">
          <p
            aria-label={t.decks.front}
            className="font-text text-2xl break-words whitespace-pre-wrap"
          >
            {card.front}
          </p>
          {revealed && (
            <>
              <hr className="border-gray/30" />
              <p
                aria-label={t.decks.back}
                className="font-text text-xl break-words whitespace-pre-wrap text-gray"
              >
                {card.back}
              </p>
            </>
          )}
        </article>
      )}

      {card && !revealed && (
        <Button onClick={() => setRevealed(true)} className="w-full md:w-auto md:self-start">
          {t.review.showAnswer}
        </Button>
      )}

      {card && revealed && (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {ANSWERS.map((a, i) => (
            <button
              key={a}
              type="button"
              disabled={busy}
              onClick={() => void answer(a)}
              aria-keyshortcuts={String(i + 1)}
              className={`flex min-h-14 flex-col items-center justify-center rounded-panel border px-3 py-2 font-sub font-semibold transition-colors disabled:opacity-50 ${answerStyle[a]}`}
            >
              <span>{t.review.answers[a]}</span>
              <span className="text-sm font-normal opacity-80">{formatInterval(card.next[a])}</span>
            </button>
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="text-yellow">
          {t.review.error}
        </p>
      )}
      {card && <p className="hidden text-sm text-gray md:block">{t.review.shortcuts}</p>}
    </section>
  );
}
