import { and, asc, eq, gte, inArray, isNull, sql } from 'drizzle-orm';
import type { Auth } from '../../auth.js';
import type { Database } from '../../db/client.js';
import { activityEvent, card, item, node, tag } from '../../db/schema/index.js';
import { createProgressRepository } from '../progress/repository.js';
import { studyDate } from '../progress/stats.js';
import { CALENDAR_DAYS, computeStats } from './compute.js';

export class StatsError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}

/**
 * Estatísticas de estudo e do acervo, calculadas dos eventos e das tabelas.
 * As revisões do modo de teste contam: elas aconteceram e mudaram os cartões.
 */
export class StatsService {
  private progress: ReturnType<typeof createProgressRepository>;

  constructor(
    private db: Database,
    private auth: Auth,
    private clock: () => Date = () => new Date(),
  ) {
    this.progress = createProgressRepository(db);
  }

  async get(headers: Headers, input: { days: number; deckId?: string }) {
    const session = await this.auth.api.getSession({ headers });
    if (!session) throw new StatsError('unauthorized', 401);
    const userId = session.user.id;
    const now = this.clock();
    const tz = (await this.progress.getTimezone(userId)) ?? 'UTC';

    // Decks vivos (para o seletor) e o filtro.
    const decks = await this.db
      .select({ id: item.id, title: item.title })
      .from(item)
      .innerJoin(node, eq(node.id, item.nodeId))
      .where(
        and(
          eq(item.userId, userId),
          eq(item.type, 'flashcard_deck'),
          isNull(item.deletedAt),
          isNull(node.deletedAt),
        ),
      )
      .orderBy(asc(item.title));
    if (input.deckId && !decks.some((d) => d.id === input.deckId)) throw new StatsError('deck_not_found', 404);
    const deckIds = input.deckId ? [input.deckId] : decks.map((d) => d.id);

    // Um dia a mais de margem: o dia de estudo vira às 04:00 no fuso do usuário.
    const since = new Date(now.getTime() - (Math.max(CALENDAR_DAYS, input.days) + 1) * 86_400_000);
    const events = await this.db
      .select({ type: activityEvent.type, occurredAt: activityEvent.occurredAt, itemId: activityEvent.itemId, data: activityEvent.data })
      .from(activityEvent)
      .where(
        and(
          eq(activityEvent.userId, userId),
          inArray(activityEvent.type, ['card_reviewed', 'checklist_completed']),
          gte(activityEvent.occurredAt, since),
        ),
      );
    // Revisões de decks apagados continuam no histórico de estudo geral; com filtro, só o deck.
    const reviews = events.filter(
      (e) => e.type === 'card_reviewed' && (!input.deckId || e.itemId === input.deckId),
    );
    const checklistDates = input.deckId
      ? []
      : [
          ...new Set(
            events
              .filter((e) => e.type === 'checklist_completed')
              .map((e) => `${studyDate(e.occurredAt, tz)} ${String(e.data.checklistId ?? e.itemId)}`),
          ),
        ].map((key) => key.slice(0, 10));

    const cards =
      deckIds.length === 0
        ? []
        : await this.db
            .select({ state: card.state, scheduledDays: card.scheduledDays, dueAt: card.dueAt })
            .from(card)
            .where(and(eq(card.userId, userId), isNull(card.deletedAt), inArray(card.deckId, deckIds)));

    const counts = await this.db
      .select({ type: item.type, count: sql<number>`count(*)::int` })
      .from(item)
      .innerJoin(node, eq(node.id, item.nodeId))
      .where(and(eq(item.userId, userId), isNull(item.deletedAt), isNull(node.deletedAt)))
      .groupBy(item.type);
    const [tags] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(tag)
      .where(eq(tag.userId, userId));
    const countOf = (type: string) => counts.find((c) => c.type === type)?.count ?? 0;

    return {
      ...computeStats({ reviews, checklistDates, cards, tz, now, days: input.days }),
      collection: {
        notes: countOf('note'),
        decks: countOf('flashcard_deck'),
        checklists: countOf('checklist'),
        links: countOf('link'),
        tags: tags?.count ?? 0,
      },
      decks,
      deckId: input.deckId ?? null,
    };
  }
}
