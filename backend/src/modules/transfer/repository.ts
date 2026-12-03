import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import {
  achievement,
  activityEvent,
  card,
  goal,
  item,
  itemTag,
  node,
  tag,
  userPreferences,
} from '../../db/schema/index.js';

export function createTransferRepository(db: Database) {
  /** Tudo o que está vivo (a lixeira fica de fora do backup). */
  async function snapshot(userId: string) {
    const nodes = await db
      .select()
      .from(node)
      .where(and(eq(node.userId, userId), isNull(node.deletedAt)))
      .orderBy(asc(node.position));
    const items = await db
      .select()
      .from(item)
      .where(and(eq(item.userId, userId), isNull(item.deletedAt)))
      .orderBy(asc(item.position));
    const cards = await db
      .select({ card })
      .from(card)
      .innerJoin(item, eq(item.id, card.deckId))
      .where(and(eq(card.userId, userId), isNull(card.deletedAt), isNull(item.deletedAt)))
      .orderBy(asc(card.position));
    const tags = await db
      .select({ itemId: itemTag.itemId, name: tag.name })
      .from(itemTag)
      .innerJoin(tag, eq(tag.id, itemTag.tagId))
      .innerJoin(item, eq(item.id, itemTag.itemId))
      .where(and(eq(itemTag.userId, userId), isNull(item.deletedAt)));
    const events = await db
      .select()
      .from(activityEvent)
      .where(eq(activityEvent.userId, userId))
      .orderBy(asc(activityEvent.occurredAt));
    const [preferences] = await db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId));
    const goals = await db.select().from(goal).where(eq(goal.userId, userId));
    const achievements = await db.select().from(achievement).where(eq(achievement.userId, userId));
    return {
      achievements,
      goals,
      nodes,
      items,
      cards: cards.map((c) => c.card),
      tags,
      events,
      timezone: preferences?.timezone ?? null,
    };
  }

  /** Ids que o usuário já tem, inclusive na lixeira. */
  async function existing(userId: string) {
    return {
      nodes: await db
        .select({ id: node.id, path: node.path, deletedAt: node.deletedAt })
        .from(node)
        .where(eq(node.userId, userId)),
      items: await db
        .select({ id: item.id, type: item.type, deletedAt: item.deletedAt })
        .from(item)
        .where(eq(item.userId, userId)),
      cards: await db.select({ id: card.id }).from(card).where(eq(card.userId, userId)),
      events: await db
        .select({ id: activityEvent.id })
        .from(activityEvent)
        .where(eq(activityEvent.userId, userId)),
    };
  }

  async function lastNodePosition(userId: string, parentId: string | null) {
    const [row] = await db
      .select({ position: node.position })
      .from(node)
      .where(
        and(
          eq(node.userId, userId),
          parentId === null ? isNull(node.parentId) : eq(node.parentId, parentId),
          isNull(node.deletedAt),
        ),
      )
      .orderBy(sql`${node.position} desc`)
      .limit(1);
    return row?.position ?? null;
  }

  async function lastItemPosition(userId: string, nodeId: string) {
    const [row] = await db
      .select({ position: item.position })
      .from(item)
      .where(and(eq(item.userId, userId), eq(item.nodeId, nodeId), isNull(item.deletedAt)))
      .orderBy(sql`${item.position} desc`)
      .limit(1);
    return row?.position ?? null;
  }

  /**
   * Grava o que falta, numa transação. `onConflictDoNothing` cobre um id que já
   * pertença a outro usuário: nada alheio é alterado.
   */
  async function insertAll(
    userId: string,
    rows: {
      nodes: (typeof node.$inferInsert)[];
      items: (typeof item.$inferInsert)[];
      cards: (typeof card.$inferInsert)[];
      events: (typeof activityEvent.$inferInsert)[];
      tags: { itemId: string; name: string }[];
      timezone: string | null;
      goals: (typeof goal.$inferInsert)[];
      achievements: (typeof achievement.$inferInsert)[];
    },
  ) {
    return db.transaction(async (tx) => {
      const count = { nodes: 0, items: 0, cards: 0 };
      const mineNodes = new Set(
        (await tx.select({ id: node.id }).from(node).where(eq(node.userId, userId))).map((r) => r.id),
      );
      for (const row of rows.nodes) {
        if (row.parentId && !mineNodes.has(row.parentId)) continue;
        const [done] = await tx.insert(node).values(row).onConflictDoNothing().returning();
        if (!done) continue;
        mineNodes.add(done.id);
        count.nodes++;
      }
      const newItems = new Set<string>();
      for (const row of rows.items) {
        if (!mineNodes.has(row.nodeId)) continue;
        const [done] = await tx.insert(item).values(row).onConflictDoNothing().returning();
        if (!done) continue;
        newItems.add(done.id);
        count.items++;
      }
      const mineItems = new Set(
        (await tx.select({ id: item.id }).from(item).where(eq(item.userId, userId))).map((r) => r.id),
      );
      for (const row of rows.cards) {
        if (!mineItems.has(row.deckId)) continue;
        const [done] = await tx.insert(card).values(row).onConflictDoNothing().returning();
        if (done) count.cards++;
      }
      for (const { itemId, name } of rows.tags) {
        if (!newItems.has(itemId)) continue;
        await tx.insert(tag).values({ userId, name }).onConflictDoNothing();
        const [found] = await tx
          .select({ id: tag.id })
          .from(tag)
          .where(and(eq(tag.userId, userId), sql`lower(${tag.name}) = lower(${name})`));
        if (found) {
          await tx.insert(itemTag).values({ userId, itemId, tagId: found.id }).onConflictDoNothing();
        }
      }
      const mineCards = new Set(
        (await tx.select({ id: card.id }).from(card).where(eq(card.userId, userId))).map((r) => r.id),
      );
      for (const row of rows.events) {
        await tx
          .insert(activityEvent)
          .values({
            ...row,
            itemId: row.itemId && mineItems.has(row.itemId) ? row.itemId : null,
            cardId: row.cardId && mineCards.has(row.cardId) ? row.cardId : null,
          })
          .onConflictDoNothing();
      }
      for (const row of rows.goals) await tx.insert(goal).values(row).onConflictDoNothing();
      for (const row of rows.achievements) {
        await tx.insert(achievement).values(row).onConflictDoNothing();
      }
      if (rows.timezone) {
        await tx
          .insert(userPreferences)
          .values({ userId, timezone: rows.timezone })
          .onConflictDoNothing();
      }
      return count;
    });
  }

  return { snapshot, existing, lastNodePosition, lastItemPosition, insertAll };
}
