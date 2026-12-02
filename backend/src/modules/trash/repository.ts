import { and, eq, inArray, isNotNull, isNull, notExists, or, sql } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { attachment, card, item, itemTag, node, tag } from '../../db/schema/index.js';

export function createTrashRepository(db: Database) {
  /** Todos os tópicos do usuário, vivos e apagados. */
  async function allNodes(userId: string) {
    return db.select().from(node).where(eq(node.userId, userId));
  }

  /** Items apagados sozinhos (os apagados junto com um tópico ficam dentro dele). */
  async function trashedItems(userId: string) {
    return db
      .select({
        id: item.id,
        nodeId: item.nodeId,
        type: item.type,
        title: item.title,
        deletedAt: item.deletedAt,
      })
      .from(item)
      .where(and(eq(item.userId, userId), isNotNull(item.deletedAt), isNull(item.trashId)));
  }

  /** Cartas apagadas de decks vivos; as de um deck apagado voltam junto com ele. */
  async function trashedCards(userId: string) {
    return db
      .select({
        id: card.id,
        title: card.front,
        deckTitle: item.title,
        deletedAt: card.deletedAt,
      })
      .from(card)
      .innerJoin(item, eq(item.id, card.deckId))
      .where(and(eq(card.userId, userId), isNotNull(card.deletedAt), isNull(item.deletedAt)));
  }

  async function restoreCard(userId: string, id: string) {
    await db
      .update(card)
      .set({ deletedAt: null, updatedAt: new Date() })
      .where(and(eq(card.id, id), eq(card.userId, userId)));
  }

  async function restoreItem(userId: string, id: string, position: string) {
    await db
      .update(item)
      .set({ deletedAt: null, position, updatedAt: new Date() })
      .where(and(eq(item.id, id), eq(item.userId, userId)));
  }

  /** Restaura os tópicos (com o path recalculado) e o que foi apagado junto. */
  async function restoreTree(
    userId: string,
    trashId: string,
    nodes: { id: string; path: string; position: string }[],
  ) {
    await db.transaction(async (tx) => {
      for (const n of nodes) {
        await tx
          .update(node)
          .set({
            deletedAt: null,
            trashId: null,
            path: n.path,
            position: n.position,
            updatedAt: new Date(),
          })
          .where(and(eq(node.id, n.id), eq(node.userId, userId)));
      }
      await tx
        .update(item)
        .set({ deletedAt: null, trashId: null, updatedAt: new Date() })
        .where(and(eq(item.userId, userId), eq(item.trashId, trashId)));
    });
  }

  /** Chaves no armazenamento dos anexos que somem junto com estes items ou anexos. */
  async function attachmentKeys(userId: string, itemIds: string[], attachmentIds: string[]) {
    if (itemIds.length === 0 && attachmentIds.length === 0) return [];
    const rows = await db
      .select({ key: attachment.storageKey })
      .from(attachment)
      .where(
        and(
          eq(attachment.userId, userId),
          or(inArray(attachment.itemId, itemIds), inArray(attachment.id, attachmentIds)),
        ),
      );
    return rows.map((r) => r.key);
  }

  async function itemIdsOfNodes(userId: string, nodeIds: string[]) {
    if (nodeIds.length === 0) return [];
    const rows = await db
      .select({ id: item.id })
      .from(item)
      .where(and(eq(item.userId, userId), inArray(item.nodeId, nodeIds)));
    return rows.map((r) => r.id);
  }

  async function deletedAttachments(userId: string) {
    return db
      .select({ id: attachment.id, deletedAt: attachment.deletedAt })
      .from(attachment)
      .where(and(eq(attachment.userId, userId), isNotNull(attachment.deletedAt)));
  }

  /** Exclusão definitiva. Cartas, anexos e tags dos items caem em cascata. */
  async function purge(
    userId: string,
    ids: { nodes: string[]; items: string[]; cards: string[]; attachments: string[] },
  ) {
    await db.transaction(async (tx) => {
      if (ids.attachments.length) {
        await tx
          .delete(attachment)
          .where(and(eq(attachment.userId, userId), inArray(attachment.id, ids.attachments)));
      }
      if (ids.cards.length) {
        await tx.delete(card).where(and(eq(card.userId, userId), inArray(card.id, ids.cards)));
      }
      if (ids.items.length) {
        await tx.delete(item).where(and(eq(item.userId, userId), inArray(item.id, ids.items)));
      }
      if (ids.nodes.length) {
        await tx.delete(node).where(and(eq(node.userId, userId), inArray(node.id, ids.nodes)));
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
    });
  }

  return {
    allNodes,
    trashedItems,
    trashedCards,
    restoreCard,
    restoreItem,
    restoreTree,
    attachmentKeys,
    itemIdsOfNodes,
    deletedAttachments,
    purge,
  };
}
