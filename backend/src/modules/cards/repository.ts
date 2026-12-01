import { and, asc, eq, gt, gte, inArray, isNull, lte, ne, sql } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { activityEvent, card, item, userPreferences } from '../../db/schema/index.js';

export type CardRow = typeof card.$inferSelect;
export type DeckRow = Pick<
  typeof item.$inferSelect,
  'id' | 'nodeId' | 'title' | 'settings' | 'position'
>;
export type CardSchedule = Pick<
  CardRow,
  | 'state'
  | 'dueAt'
  | 'stability'
  | 'difficulty'
  | 'scheduledDays'
  | 'learningSteps'
  | 'reps'
  | 'lapses'
  | 'lastReviewAt'
>;

const deckColumns = {
  id: item.id,
  nodeId: item.nodeId,
  title: item.title,
  settings: item.settings,
  position: item.position,
};

/** Deck vivo do usuário (o item não está apagado). */
const liveDeck = (userId: string) =>
  and(eq(item.userId, userId), eq(item.type, 'flashcard_deck'), isNull(item.deletedAt));

export function createCardRepository(db: Database) {
  async function findDeck(deckId: string, userId: string): Promise<DeckRow | undefined> {
    const [row] = await db
      .select(deckColumns)
      .from(item)
      .where(and(eq(item.id, deckId), liveDeck(userId)));
    return row;
  }

  async function listDecks(userId: string): Promise<DeckRow[]> {
    return db.select(deckColumns).from(item).where(liveDeck(userId)).orderBy(asc(item.position));
  }

  async function listByDeck(userId: string, deckId: string): Promise<CardRow[]> {
    return db
      .select()
      .from(card)
      .where(and(eq(card.userId, userId), eq(card.deckId, deckId), isNull(card.deletedAt)))
      .orderBy(asc(card.position));
  }

  /** Card vivo de um deck vivo. */
  async function findCard(id: string, userId: string): Promise<CardRow | undefined> {
    const [row] = await db
      .select({ card })
      .from(card)
      .innerJoin(item, eq(item.id, card.deckId))
      .where(and(eq(card.id, id), eq(card.userId, userId), isNull(card.deletedAt), liveDeck(userId)));
    return row?.card;
  }

  async function lastPosition(userId: string, deckId: string): Promise<string | null> {
    const [row] = await db
      .select({ position: card.position })
      .from(card)
      .where(and(eq(card.userId, userId), eq(card.deckId, deckId)))
      .orderBy(sql`${card.position} desc`)
      .limit(1);
    return row?.position ?? null;
  }

  async function insert(input: {
    userId: string;
    deckId: string;
    front: string;
    back: string;
    position: string;
  }): Promise<CardRow> {
    const [row] = await db.insert(card).values(input).returning();
    if (!row) throw new Error('Falha ao inserir card');
    return row;
  }

  async function update(
    id: string,
    userId: string,
    input: Partial<Pick<CardRow, 'front' | 'back'>>,
  ): Promise<CardRow | undefined> {
    const [row] = await db
      .update(card)
      .set({ ...input, updatedAt: new Date() })
      .where(and(eq(card.id, id), eq(card.userId, userId), isNull(card.deletedAt)))
      .returning();
    return row;
  }

  async function softDelete(id: string, userId: string): Promise<CardRow | undefined> {
    const [row] = await db
      .update(card)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(card.id, id), eq(card.userId, userId), isNull(card.deletedAt)))
      .returning();
    return row;
  }

  /** Cards já estudados (não novos) com vencimento até `until`, mais antigos primeiro. */
  async function dueCards(userId: string, deckIds: string[], until: Date, after?: Date) {
    if (deckIds.length === 0) return [];
    return db
      .select()
      .from(card)
      .where(
        and(
          eq(card.userId, userId),
          inArray(card.deckId, deckIds),
          isNull(card.deletedAt),
          ne(card.state, 0),
          lte(card.dueAt, until),
          after ? gt(card.dueAt, after) : undefined,
        ),
      )
      .orderBy(asc(card.dueAt));
  }

  async function newCards(userId: string, deckId: string, limit: number) {
    if (limit <= 0) return [];
    return db
      .select()
      .from(card)
      .where(
        and(
          eq(card.userId, userId),
          eq(card.deckId, deckId),
          isNull(card.deletedAt),
          eq(card.state, 0),
        ),
      )
      .orderBy(asc(card.position))
      .limit(limit);
  }

  async function countByDeck(userId: string, deckIds: string[], now: Date) {
    if (deckIds.length === 0) return new Map<string, { due: number; fresh: number }>();
    const rows = await db
      .select({
        deckId: card.deckId,
        due: sql<number>`count(*) filter (where ${card.state} <> 0 and ${card.dueAt} <= ${now})::int`,
        fresh: sql<number>`count(*) filter (where ${card.state} = 0)::int`,
      })
      .from(card)
      .where(and(eq(card.userId, userId), inArray(card.deckId, deckIds), isNull(card.deletedAt)))
      .groupBy(card.deckId);
    return new Map(rows.map((r) => [r.deckId, { due: r.due, fresh: r.fresh }]));
  }

  /** Cards novos estudados por deck desde `since` (pelos eventos de revisão). */
  async function newStudiedSince(userId: string, since: Date) {
    const rows = await db
      .select({ deckId: activityEvent.itemId, n: sql<number>`count(*)::int` })
      .from(activityEvent)
      .where(
        and(
          eq(activityEvent.userId, userId),
          eq(activityEvent.type, 'card_reviewed'),
          gte(activityEvent.occurredAt, since),
          sql`(${activityEvent.data}->>'stateBefore')::int = 0`,
        ),
      )
      .groupBy(activityEvent.itemId);
    return new Map(rows.map((r) => [r.deckId, r.n]));
  }

  /** Grava o novo agendamento e o evento na mesma transação. */
  async function recordReview(
    id: string,
    userId: string,
    schedule: CardSchedule,
    event: { itemId: string; occurredAt: Date; data: Record<string, unknown> },
  ): Promise<CardRow | undefined> {
    return db.transaction(async (tx) => {
      const [row] = await tx
        .update(card)
        .set({ ...schedule, updatedAt: new Date() })
        .where(and(eq(card.id, id), eq(card.userId, userId), isNull(card.deletedAt)))
        .returning();
      if (!row) return undefined;
      await tx.insert(activityEvent).values({
        userId,
        type: 'card_reviewed',
        occurredAt: event.occurredAt,
        itemId: event.itemId,
        cardId: id,
        data: event.data,
      });
      return row;
    });
  }

  async function getTimezone(userId: string): Promise<string | undefined> {
    const [row] = await db
      .select({ timezone: userPreferences.timezone })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId));
    return row?.timezone;
  }

  async function setTimezone(userId: string, timezone: string) {
    await db
      .insert(userPreferences)
      .values({ userId, timezone })
      .onConflictDoUpdate({
        target: userPreferences.userId,
        set: { timezone, updatedAt: new Date() },
      });
  }

  return {
    findDeck,
    listDecks,
    listByDeck,
    findCard,
    lastPosition,
    insert,
    update,
    softDelete,
    dueCards,
    newCards,
    countByDeck,
    newStudiedSince,
    recordReview,
    getTimezone,
    setTimezone,
  };
}
