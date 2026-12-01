import { and, asc, desc, eq, inArray, isNotNull, isNull, notExists, notInArray, sql } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { item, itemTag, node, tag } from '../../db/schema/index.js';

export type TagRef = { id: string; name: string };

export function createTagRepository(db: Database) {
  /** Tags de vários items de uma vez, em ordem alfabética. */
  async function tagsForItems(userId: string, itemIds: string[]): Promise<Map<string, TagRef[]>> {
    const map = new Map<string, TagRef[]>();
    if (itemIds.length === 0) return map;
    const rows = await db
      .select({ itemId: itemTag.itemId, id: tag.id, name: tag.name })
      .from(itemTag)
      .innerJoin(tag, eq(tag.id, itemTag.tagId))
      .where(and(eq(itemTag.userId, userId), inArray(itemTag.itemId, itemIds)))
      .orderBy(asc(sql`lower(${tag.name})`));
    for (const r of rows) {
      const list = map.get(r.itemId) ?? [];
      list.push({ id: r.id, name: r.name });
      map.set(r.itemId, list);
    }
    return map;
  }

  /** Todas as tags com a contagem de items vivos. */
  async function listWithCounts(userId: string) {
    return db
      .select({
        id: tag.id,
        name: tag.name,
        count: sql<number>`count(${item.id})::int`,
      })
      .from(tag)
      .leftJoin(itemTag, eq(itemTag.tagId, tag.id))
      .leftJoin(item, and(eq(item.id, itemTag.itemId), isNull(item.deletedAt)))
      .where(eq(tag.userId, userId))
      .groupBy(tag.id, tag.name)
      .orderBy(asc(sql`lower(${tag.name})`));
  }

  /**
   * Define as tags de um item (substitui as atuais). Cria as que não existem,
   * reaproveita sem diferenciar maiúsculas e apaga tags que ficaram sem item.
   */
  async function setItemTags(userId: string, itemId: string, names: string[]): Promise<TagRef[]> {
    return db.transaction(async (tx) => {
      const ids: string[] = [];
      for (const name of names) {
        await tx.insert(tag).values({ userId, name }).onConflictDoNothing();
        const [row] = await tx
          .select({ id: tag.id })
          .from(tag)
          .where(and(eq(tag.userId, userId), sql`lower(${tag.name}) = lower(${name})`));
        if (row) ids.push(row.id);
      }

      await tx
        .delete(itemTag)
        .where(
          and(
            eq(itemTag.userId, userId),
            eq(itemTag.itemId, itemId),
            ids.length ? notInArray(itemTag.tagId, ids) : undefined,
          ),
        );
      if (ids.length) {
        await tx
          .insert(itemTag)
          .values(ids.map((tagId) => ({ userId, itemId, tagId })))
          .onConflictDoNothing();
      }

      // Tags sem nenhum item somem das sugestões.
      await tx
        .delete(tag)
        .where(
          and(
            eq(tag.userId, userId),
            notExists(tx.select({ one: sql`1` }).from(itemTag).where(eq(itemTag.tagId, tag.id))),
          ),
        );

      return tx
        .select({ id: tag.id, name: tag.name })
        .from(itemTag)
        .innerJoin(tag, eq(tag.id, itemTag.tagId))
        .where(and(eq(itemTag.userId, userId), eq(itemTag.itemId, itemId)))
        .orderBy(asc(sql`lower(${tag.name})`));
    });
  }

  /** Favoritos vivos, mais recentes primeiro. */
  async function favorites(userId: string) {
    const nodes = await db
      .select({ id: node.id, title: node.title })
      .from(node)
      .where(and(eq(node.userId, userId), isNotNull(node.favoritedAt), isNull(node.deletedAt)))
      .orderBy(desc(node.favoritedAt));
    const items = await db
      .select({ id: item.id, nodeId: item.nodeId, type: item.type, title: item.title })
      .from(item)
      .where(and(eq(item.userId, userId), isNotNull(item.favoritedAt), isNull(item.deletedAt)))
      .orderBy(desc(item.favoritedAt));
    return { nodes, items };
  }

  return { tagsForItems, listWithCounts, setItemTags, favorites };
}
